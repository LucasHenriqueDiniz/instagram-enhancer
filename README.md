# Instagram Enhancer

<img src=".github/settings.webp" alt="The settings of the extension, on the Download page: switches for the download button on images, videos and stories" width="100%" />

**[Download](https://github.com/LucasHenriqueDiniz/instagram-enhancer/releases)** · A Chrome extension that gives Instagram on the computer what it does not have, and hides what you do not want to see. Almost everything starts off, so you turn on only what you like.

- **Download:** a button to save photos, videos and stories, or to open them in a new tab
- **Video:** a real progress bar, full screen, a volume it remembers, repeat, and pause when you leave the tab
- **Hide:** ads, suggestions, Reels, Explore, stories, comments, notes, like counts and the message window
- **Look:** light or dark theme, grayscale, square corners, centered feed
- **Export:** your followers, who you follow and the comments of a post, to CSV or JSON. It asks before it starts and goes slowly, because Instagram may limit an account that reads too much

It works in Chrome, Edge, Brave and other Chromium browsers. What it does with data is in the [privacy policy](PRIVACY_POLICY.md).

## Installing it

It is not in the Chrome Web Store.

1. Download `load-unpacked.zip` from the [releases](https://github.com/LucasHenriqueDiniz/instagram-enhancer/releases) and extract it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder.

## Changing it

```bash
npm install
npm run typecheck
npm run build      # then load this folder in chrome://extensions
```

What changes the page is in `src/content/main.ts`. The switch **Improve performance** blocks requests that Instagram makes in the background, and stops doing it whenever a conversation is open.

This extension has no connection with Instagram or Meta.
