# Instagram Enhancer

Instagram Enhancer is a Manifest V3 browser extension that adds practical controls to Instagram while keeping features optional and user-driven.

## What this extension includes

### Download
- Show download buttons for media
- Enable per-type controls:
  - Download for videos
  - Download for images
  - Download for stories
- Optional "Open in new tab" media button

### Media controls
- Enable enhanced video controls
- Media control bar on:
  - Feed
  - Stories
  - Post pages
- Fullscreen button toggle
- Remember video volume
- Pause video when tab/window loses focus
- Autoloop videos

### Hide / distraction controls
- Feed and navigation:
  - Hide Reels
  - Hide Explore
  - Hide Stories
  - Hide Stories sidebar
  - Hide sidebar suggestions
- Interface:
  - Hide floating repost bubble
  - Hide messages overlay
  - Hide Threads button
  - Hide Meta menu button
  - Hide Notes
- Social / privacy:
  - Hide comments
  - Hide vanity metrics (likes/comments counts)
  - Hide message "seen" status
- Ads:
  - Hide ads

### General UI customization
- Force Instagram theme: Auto, Light, Dark
- Grayscale mode
- Square UI mode (focused on avatar/shape styling)
- Center feed layout
- Sidebar avatar preview tooltip
- Popup/options language selection

### Performance
- Improve performance toggle with safe defaults for messages
- Aggressive optimization is automatically enabled only when message overlay is hidden and no Direct page is open

### Export tools (in popup)
- Followers/following export
- Comments export
- Export risk consent and pacing controls
- CSV/JSON export actions

### Options page extras
- Changelog tab
- Donate tab (support link)
- Direct GitHub link

## Requirements

- Node.js 18+
- Chromium-based browser (Chrome, Edge, Brave)

## Local setup

```bash
npm install
npm run typecheck
npm run build
```

Load unpacked extension in `chrome://extensions` using the repository root.

## Scripts

- `npm run typecheck`: TypeScript validation
- `npm run build`: builds extension bundles into `dist/` and generates `CHANGE_LOG.html` from `CHANGE_LOG.md`
- `npm run prepare:local`: creates `load-unpacked/` for quick local loading
- `npm run package:zip`: generates release zip artifacts

## Permissions notes

- `declarativeNetRequest`: used only by DEV network profiles to block selected low-value/realtime requests for performance experiments.

## Project structure

- `manifest.json`
- `popup.html`
- `options.html`
- `CHANGE_LOG.md`
- `src/background/service-worker.ts`
- `src/content/main.ts`
- `src/popup/popup.ts`
- `src/options/options.ts`
- `src/lib/`
