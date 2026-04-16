# Instagram Enhancer

Chrome extension (Manifest V3) to improve Instagram browsing with practical tweaks.

## Current Features

- Download button for post photos/videos and media in dialogs
- Optional open-in-new-tab button next to download
- Native video controls enabled on Instagram videos
- Remembers last video volume/mute state
- Option to hide sponsored posts
- Popup and options page with configurable behavior

## Target URL

- `https://www.instagram.com/*`

## Quick Start

```bash
npm install
npm run typecheck
npm run build
```

Then load the extension from the repository root in `chrome://extensions` with Developer mode enabled.

## Commands

- `npm run build` -> bundles scripts to `dist/`
- `npm run prepare:local` -> creates `load-unpacked/` ready for Chrome local load
- `npm run package:zip` -> creates release zip files

## Project Structure

- `manifest.json`
- `popup.html`
- `options.html`
- `src/content/main.ts`
- `src/background/service-worker.ts`
- `src/popup/popup.ts`
- `src/options/options.ts`
- `src/lib/*`
