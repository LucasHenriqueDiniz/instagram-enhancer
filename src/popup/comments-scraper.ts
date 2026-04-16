import type { CommentData, CommentsExportState } from "../lib/types";

const LOG = "[Comments Scraper]";

// Instagram GraphQL query hash for fetching comments
// Source: Extracted from DELETE-export-comments extension
const QUERY_HASH = "33ba35852cb50da46f5b5e889df7d159";

/**
 * Parse Instagram post URL and extract shortcode (POST_ID)
 * Supports: instagram.com/p/POST_ID/ or instagram.com/p/POST_ID/?...
 */
export function parseInstagramPostUrl(url: string): string | null {
  try {
    const urlObj = new URL(url.startsWith("http") ? url : `https://${url}`);
    const match = urlObj.pathname.match(/\/p\/([A-Za-z0-9_-]+)/);
    return match ? match[1] : null;
  } catch {
    console.error(`${LOG} Failed to parse URL:`, url);
    return null;
  }
}

/**
 * Fetch comments using Instagram's GraphQL API
 * Endpoint: https://www.instagram.com/graphql/query/
 * 
 * Based on Instagram's internal API used by web interface.
 * Source: Extracted from instagram-enhancer DELETE-export-comments
 */
async function fetchCommentsPage(
  shortcode: string,
  cursor: string | null = null
): Promise<{ comments: CommentData[]; hasNextPage: boolean; nextCursor: string | null; totalCount: number }> {
  try {
    // Build GraphQL query URL
    const url = new URL("https://www.instagram.com/graphql/query/");
    url.searchParams.set("query_hash", QUERY_HASH);
    url.searchParams.set(
      "variables",
      JSON.stringify({
        shortcode: shortcode,
        after: cursor || "",
        first: 50 // Fetch 50 comments per page
      })
    );

    console.log(`${LOG} Fetching comments for shortcode:`, shortcode, `(cursor: ${cursor ? "yes" : "none"})`);

    const response = await fetch(url.toString(), {
      method: "GET",
      credentials: "include",
      headers: {
        "X-Requested-With": "XMLHttpRequest"
      }
    });

    console.log(`${LOG} Response status:`, response.status, response.statusText);

    if (!response.ok) {
      const text = await response.text();
      const isHtml = text.includes("<!DOCTYPE") || text.includes("<html");
      console.error(
        `${LOG} API error (${response.status}):`,
        isHtml ? "[HTML response - endpoint may be wrong]" : text.substring(0, 200)
      );
      throw new Error(`GraphQL API returned ${response.status}`);
    }

    const data = await response.json() as any;

    // Check for GraphQL errors
    if (data.errors && data.errors.length > 0) {
      console.error(`${LOG} GraphQL errors:`, data.errors);
      throw new Error(`GraphQL error: ${data.errors[0].message}`);
    }

    // Parse comments from GraphQL response
    // Structure: data.shortcode_media.edge_media_to_comment.edges[].node
    const commentData = data.data?.shortcode_media?.edge_media_to_comment;
    if (!commentData) {
      console.warn(`${LOG} No comments found in response`);
      return { comments: [], hasNextPage: false, nextCursor: null, totalCount: 0 };
    }

    const comments: CommentData[] = (commentData.edges || []).map((edge: any) => ({
      id: edge.node?.id || "",
      text: edge.node?.text || "",
      username: edge.node?.owner?.username || "unknown",
      timestamp: edge.node?.created_at ? edge.node.created_at * 1000 : 0,
      likeCount: edge.node?.viewer_has_liked ? (edge.node?.edge_liked_by?.count || 0) : 0
    }));

    const pageInfo = commentData.page_info;
    const hasNextPage = Boolean(pageInfo?.has_next_page);
    const nextCursor = pageInfo?.end_cursor || null;
    const totalCount = commentData.count || comments.length;

    console.log(
      `${LOG} Fetched ${comments.length} comments, total: ${totalCount}, has_next: ${hasNextPage}`
    );

    return {
      comments,
      hasNextPage,
      nextCursor,
      totalCount
    };
  } catch (error) {
    console.error(`${LOG} Fetch error:`, error);
    throw error;
  }
}

/**
 * Create initial state for comments scraping
 */
export function createCommentsState(postUrl: string, shortcode: string): CommentsExportState {
  return {
    postId: shortcode,
    postUrl,
    comments: [],
    hasNextPage: false,
    cursor: null,
    loading: false,
    error: null,
    totalCount: 0
  };
}

/**
 * Fetch initial batch of comments
 */
export async function fetchInitialComments(shortcode: string): Promise<CommentsExportState> {
  const state = createCommentsState("", shortcode);
  state.loading = true;

  try {
    const result = await fetchCommentsPage(shortcode, null);
    state.comments = result.comments;
    state.hasNextPage = result.hasNextPage;
    state.cursor = result.nextCursor;
    state.totalCount = result.totalCount;
    state.loading = false;
  } catch (error) {
    state.error = `${error instanceof Error ? error.message : "Unknown error"}`;
    state.loading = false;
  }

  return state;
}

/**
 * Fetch more comments with delay to avoid rate limiting
 * Delay defaults to 1000ms between requests (like the original extension)
 */
export async function fetchMoreComments(state: CommentsExportState, delayMs: number = 1000): Promise<CommentsExportState> {
  if (!state.cursor || !state.hasNextPage) {
    state.error = "No more pages available";
    return state;
  }

  state.loading = true;

  try {
    // Wait before making the next request
    await new Promise(resolve => setTimeout(resolve, delayMs));
    
    const result = await fetchCommentsPage(state.postId, state.cursor);
    state.comments = [...state.comments, ...result.comments];
    state.hasNextPage = result.hasNextPage;
    state.cursor = result.nextCursor;
    state.totalCount = result.totalCount;
    state.loading = false;
  } catch (error) {
    state.error = `${error instanceof Error ? error.message : "Unknown error"}`;
    state.loading = false;
  }

  return state;
}

/**
 * Export comments to JSON format
 */
export function exportToJson(comments: CommentData[]): string {
  return JSON.stringify(comments, null, 2);
}

/**
 * Export comments to CSV format
 */
export function exportToCsv(comments: CommentData[]): string {
  const headers = ["ID", "Username", "Comment", "Timestamp", "Likes"];
  const rows = comments.map((c) => [
    c.id,
    c.username,
    `"${c.text.replace(/"/g, '""')}"`, // Escape quotes in CSV
    new Date(c.timestamp).toISOString(),
    c.likeCount.toString()
  ]);

  return [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
}

/**
 * Trigger file download
 */
export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
