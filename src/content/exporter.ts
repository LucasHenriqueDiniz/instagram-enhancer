import type { ExportMode, ExportStatus } from "../lib/types";

type ExportRow = {
  username: string;
  fullName: string;
  profileUrl: string;
  isPrivate: boolean;
  isVerified: boolean;
  profilePicUrl: string;
};

type GraphQlPage = {
  edges: Array<{ node: any }>;
  page_info?: {
    has_next_page?: boolean;
    end_cursor?: string | null;
  };
};

const DEFAULT_APP_ID = "936619743392459";
const FOLLOWERS_DOC_ID = "37479f2b8209594dde7facb0d904896a";
const FOLLOWING_DOC_ID = "58712303d941c6855d4e888c5f0cd22f";
const FOLLOWERS_QUERY_HASH = "c76146de99bb02f6415203be841dd25a";
const FOLLOWING_QUERY_HASH = "d04b0a864b4b54837c0d870b0e77e076";

function now(): number {
  return Date.now();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function cleanUsername(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const urlMatch = trimmed.match(/instagram\.com\/([A-Za-z0-9._]+)\/?/i);
  if (urlMatch?.[1]) return urlMatch[1];
  return trimmed.replace(/^@+/, "").replace(/\/+$/, "");
}

function getCookieValue(name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match?.[1] ? decodeURIComponent(match[1]) : "";
}

function findAppIdFromPage(): string {
  const appIdPattern = /"X-IG-App-ID":"(\d+)"/;
  const bodyScripts = document.querySelectorAll("body > script");
  for (let i = 0; i < bodyScripts.length; i += 1) {
    const text = bodyScripts[i].textContent || "";
    const match = text.match(appIdPattern);
    if (match?.[1]) return match[1];
  }
  return DEFAULT_APP_ID;
}

function csvEscape(value: string): string {
  if (value.includes(",") || value.includes("\n") || value.includes("\"")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

class InstagramExporter {
  private rows: ExportRow[] = [];

  private seen = new Set<string>();

  private userId = "";

  private cursor = "";

  private running = false;

  private paused = false;

  private finished = false;

  private delayMs = 1200;

  private mode: ExportMode = "followers";

  private targetUsername = "";

  private errors = 0;

  private lastError = "";

  private startedAt = 0;

  private updatedAt = 0;

  private pagesFetched = 0;

  private lastBatchCount = 0;

  private hasNextPage = false;

  status(): ExportStatus {
    return {
      running: this.running,
      paused: this.paused,
      finished: this.finished,
      mode: this.mode,
      targetUsername: this.targetUsername,
      delayMs: this.delayMs,
      totalProfiles: this.rows.length,
      pagesFetched: this.pagesFetched,
      lastBatchCount: this.lastBatchCount,
      hasNextPage: this.hasNextPage,
      cursor: this.cursor,
      errors: this.errors,
      lastError: this.lastError,
      startedAt: this.startedAt,
      updatedAt: this.updatedAt || now()
    };
  }

  reset(): ExportStatus {
    this.rows = [];
    this.seen.clear();
    this.userId = "";
    this.cursor = "";
    this.running = false;
    this.paused = false;
    this.finished = false;
    this.delayMs = 1200;
    this.mode = "followers";
    this.targetUsername = "";
    this.errors = 0;
    this.lastError = "";
    this.startedAt = 0;
    this.updatedAt = now();
    this.pagesFetched = 0;
    this.lastBatchCount = 0;
    this.hasNextPage = false;
    return this.status();
  }

  pause(): ExportStatus {
    this.running = false;
    this.paused = true;
    this.updatedAt = now();
    return this.status();
  }

  async start(usernameInput: string, mode: ExportMode, delayMs: number): Promise<ExportStatus> {
    const username = cleanUsername(usernameInput);
    if (!username) throw new Error("Missing username");
    this.reset();
    this.mode = mode;
    this.targetUsername = username;
    this.delayMs = Math.max(1200, Math.min(15000, Math.floor(delayMs || 1200)));
    this.startedAt = now();
    this.updatedAt = this.startedAt;
    this.running = true;
    this.paused = false;
    await this.resolveUserId();
    void this.loop();
    return this.status();
  }

  async resume(): Promise<ExportStatus> {
    if (!this.targetUsername || !this.userId) throw new Error("No paused export to continue");
    if (this.running) return this.status();
    this.running = true;
    this.paused = false;
    this.finished = false;
    this.updatedAt = now();
    void this.loop();
    return this.status();
  }

  async downloadCsv(): Promise<{ ok: true; filename: string; count: number } | { ok: false; error: string }> {
    if (this.rows.length === 0) {
      return { ok: false, error: "No collected rows yet" };
    }
    const header = ["username", "full_name", "profile_url", "is_private", "is_verified", "profile_pic_url"].join(",");
    const lines = this.rows.map((row) =>
      [
        csvEscape(row.username),
        csvEscape(row.fullName),
        csvEscape(row.profileUrl),
        String(row.isPrivate),
        String(row.isVerified),
        csvEscape(row.profilePicUrl)
      ].join(",")
    );
    const csv = [header, ...lines].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const filename = `${this.targetUsername}_${this.mode}_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, filename, count: this.rows.length };
  }

  private async loop(): Promise<void> {
    while (this.running) {
      try {
        const page = await this.fetchPage();
        const edges = page.edges || [];
        this.lastBatchCount = edges.length;
        this.pagesFetched += 1;
        for (const edge of edges) {
          const node = edge?.node;
          const username = (node?.username || "").trim();
          if (!username || this.seen.has(username)) continue;
          this.seen.add(username);
          this.rows.push({
            username,
            fullName: node?.full_name || "",
            profileUrl: `https://www.instagram.com/${username}/`,
            isPrivate: Boolean(node?.is_private),
            isVerified: Boolean(node?.is_verified),
            profilePicUrl: node?.profile_pic_url || ""
          });
        }

        const hasNext = Boolean(page.page_info?.has_next_page);
        this.hasNextPage = hasNext;
        this.cursor = page.page_info?.end_cursor || "";
        this.updatedAt = now();

        if (!hasNext || !this.cursor) {
          this.running = false;
          this.paused = false;
          this.finished = true;
          this.updatedAt = now();
          return;
        }

        await sleep(this.delayMs);
      } catch (error) {
        this.errors += 1;
        this.lastError = error instanceof Error ? error.message : "Unknown export error";
        this.updatedAt = now();
        this.running = false;
        this.paused = true;
        this.finished = false;
        return;
      }
    }
  }

  private async resolveUserId(): Promise<void> {
    const token = getCookieValue("csrftoken");
    const response = await fetch(
      `https://i.instagram.com/api/v1/users/web_profile_info/?username=${encodeURIComponent(this.targetUsername)}`,
      {
        credentials: "include",
        headers: {
          "x-csrftoken": token,
          "x-ig-app-id": findAppIdFromPage(),
          "x-requested-with": "XMLHttpRequest"
        }
      }
    );
    if (!response.ok) throw new Error(`Failed profile lookup (${response.status})`);
    const data = await response.json();
    const id = data?.data?.user?.id;
    if (!id) throw new Error("Could not resolve Instagram user id");
    this.userId = String(id);
  }

  private async fetchPage(): Promise<GraphQlPage> {
    const token = getCookieValue("csrftoken");
    const variables = {
      id: this.userId,
      include_reel: true,
      fetch_mutual: false,
      first: 50,
      after: this.cursor || null
    };

    const tryUrls = this.mode === "followers"
      ? [
          `https://www.instagram.com/graphql/query/?doc_id=${FOLLOWERS_DOC_ID}&variables=${encodeURIComponent(JSON.stringify(variables))}`,
          `https://www.instagram.com/graphql/query/?query_hash=${FOLLOWERS_QUERY_HASH}&variables=${encodeURIComponent(JSON.stringify(variables))}`
        ]
      : [
          `https://www.instagram.com/graphql/query/?doc_id=${FOLLOWING_DOC_ID}&variables=${encodeURIComponent(JSON.stringify(variables))}`,
          `https://www.instagram.com/graphql/query/?query_hash=${FOLLOWING_QUERY_HASH}&variables=${encodeURIComponent(JSON.stringify(variables))}`
        ];

    let lastError = "";
    for (const url of tryUrls) {
      const response = await fetch(url, {
        credentials: "include",
        headers: {
          "x-csrftoken": token,
          "x-ig-app-id": findAppIdFromPage(),
          "x-requested-with": "XMLHttpRequest"
        }
      });
      if (!response.ok) {
        lastError = `Instagram query failed (${response.status})`;
        continue;
      }
      const json = await response.json();
      const user = json?.data?.user;
      const branch = this.mode === "followers" ? user?.edge_followed_by : user?.edge_follow;
      if (branch?.edges) {
        return branch as GraphQlPage;
      }
      lastError = "Unexpected response shape";
    }

    throw new Error(lastError || "Failed to fetch export page");
  }
}

export const instagramExporter = new InstagramExporter();
