import { build } from "esbuild";
import { mkdir, rm, cp, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = process.cwd();
const dist = resolve(root, "dist");
const changelogMdPath = resolve(root, "CHANGE_LOG.md");
const changelogHtmlPath = resolve(root, "CHANGE_LOG.html");

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function markdownToHtml(markdown) {
  const lines = markdown.split(/\r?\n/);
  const html = [];
  let inList = false;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      if (inList) {
        html.push("</ul>");
        inList = false;
      }
      continue;
    }

    if (trimmed.startsWith("# ")) {
      if (inList) {
        html.push("</ul>");
        inList = false;
      }
      html.push(`<h1>${escapeHtml(trimmed.slice(2).trim())}</h1>`);
      continue;
    }

    if (trimmed.startsWith("## ")) {
      if (inList) {
        html.push("</ul>");
        inList = false;
      }
      html.push(`<h2>${escapeHtml(trimmed.slice(3).trim())}</h2>`);
      continue;
    }

    if (trimmed.startsWith("### ")) {
      if (inList) {
        html.push("</ul>");
        inList = false;
      }
      html.push(`<h3>${escapeHtml(trimmed.slice(4).trim())}</h3>`);
      continue;
    }

    if (trimmed.startsWith("- ")) {
      if (!inList) {
        html.push("<ul>");
        inList = true;
      }
      html.push(`<li>${escapeHtml(trimmed.slice(2).trim())}</li>`);
      continue;
    }

    if (inList) {
      html.push("</ul>");
      inList = false;
    }

    html.push(`<p>${escapeHtml(trimmed)}</p>`);
  }

  if (inList) html.push("</ul>");

  return html.join("\n");
}

async function generateChangelogHtml() {
  let markdown = "# Changelog\n\nNo changelog entries yet.";

  try {
    markdown = await readFile(changelogMdPath, "utf-8");
  } catch {
    // keep fallback content
  }

  const content = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Changelog</title>
    <style>
      body {
        margin: 0;
        padding: 16px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 14px;
        line-height: 1.5;
        color: #1f1f1f;
        background: #fff;
      }
      h1 { margin: 0 0 12px; font-size: 20px; }
      h2 { margin: 16px 0 8px; font-size: 16px; }
      h3 { margin: 12px 0 6px; font-size: 14px; }
      ul { margin: 0 0 10px; padding-left: 18px; }
      li { margin: 4px 0; }
      p { margin: 0 0 10px; }
    </style>
  </head>
  <body>
${markdownToHtml(markdown)}
  </body>
</html>
`;

  await writeFile(changelogHtmlPath, content, "utf-8");
}

async function run() {
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });

  await build({
    entryPoints: {
      "background/service-worker": "src/background/service-worker.ts",
      "content/preload": "src/content/preload.ts",
      "content/main": "src/content/main.ts",
      "content/no-pause-page": "src/content/no-pause-page.ts",
      "content/video-hijack": "src/content/video-hijack.ts",
      "popup/popup": "src/popup/popup.ts",
      "popup/inline": "src/popup/inline.ts",
      "options/options": "src/options/options.ts"
    },
    outdir: dist,
    bundle: true,
    format: "iife",
    target: ["chrome110"],
    sourcemap: false,
    minify: false,
    logLevel: "info"
  });

  // Copy assets (CSS, icons, etc.) to dist
  await cp(resolve(root, "src/assets"), resolve(dist, "assets"), { recursive: true });

  await generateChangelogHtml();

  console.log("Build complete. Load project root in chrome://extensions");
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
