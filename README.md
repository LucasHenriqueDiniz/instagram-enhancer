# Instagram Enhancer

Instagram Enhancer is a Manifest V3 extension for Chromium browsers that adds optional quality-of-life controls to Instagram, with a focus on safe defaults and user control.

## Highlights

- Download media buttons (videos, images, stories)
- Enhanced video controls and media bar toggles
- Privacy and distraction controls (comments, notes, Reels/Explore, message overlay, and more)
- UI customization (theme forcing, grayscale, square style, centered feed layout)
- Built-in export tools for followers/following and comments
- **Improve performance** mode with message-safe behavior

## Feature Overview

### Download & Media

- Download buttons for posts and stories
- Optional "Open in new tab" button
- Video controls with per-surface media bar toggles (feed, stories, posts)
- Volume memory, pause-on-blur, and autoloop

### Privacy & Distraction Controls

- Hide ads/sponsored content
- Hide comments, notes, vanity metrics, and seen status
- Hide Reels/Explore/Stories entries and sidebar sections
- Hide Meta menu entry and floating repost bubble

### Appearance

- Force Instagram theme (`auto`, `light`, `dark`)
- Grayscale mode
- Square visual style
- Centered feed layout
- Sidebar avatar preview tooltip

### Performance Mode

- Single toggle: **Improve performance**
- Uses safe behavior by default
- Only applies aggressive request blocking when:
  - message overlay is hidden, and
  - no Direct page is open

### Export Tools

- Export followers/following
- Export comments
- Risk-consent and pacing controls
- CSV/JSON output actions

## Requirements

- Node.js 18+
- Chromium-based browser (Chrome, Edge, Brave)

## Local Development

```bash
npm install
npm run typecheck
npm run build
```

Then load the extension in `chrome://extensions` using **Load unpacked** and select the repository root.

## Available Scripts

- `npm run typecheck` - Run TypeScript checks
- `npm run build` - Build extension bundles into `dist/` and generate `CHANGE_LOG.html`
- `npm run prepare:local` - Create a `load-unpacked/` folder for quick local loading
- `npm run package:zip` - Generate release zip artifacts

## Permission Note

- `declarativeNetRequest` is used by **Improve performance** mode to apply request filtering rules with message-safe defaults.

## Project Structure

- `manifest.json`
- `popup.html`
- `options.html`
- `CHANGE_LOG.md`
- `src/background/service-worker.ts`
- `src/content/main.ts`
- `src/popup/popup.ts`
- `src/options/options.ts`
- `src/lib/`
