# AGENTS

Guidelines for contributors and coding agents working in this repository.

## Goal

Build and maintain an Instagram-focused browser extension with clear user controls and safe defaults.

## Product Rules

1. Keep features optional behind settings toggles.
2. Do not break Instagram core navigation or media playback.
3. Prefer resilient selectors and mutation observers over brittle class-only selectors.
4. Avoid aggressive polling when an observer can do the job.
5. Keep UI labels simple and translatable.

## Code Rules

1. TypeScript only for source files in `src/`.
2. Keep content-script logic modular and idempotent (safe to run multiple times).
3. Do not introduce blocking network calls in hot DOM loops.
4. Use `chrome.storage.sync` for settings and `chrome.storage.local` for runtime preferences like saved volume.
5. Any new permission in `manifest.json` must have a matching feature justification in `README.md`.

## Verification Checklist

Before finishing a change, validate:

- `npm run typecheck`
- `npm run build`
- Extension loads in `chrome://extensions`
- Main features still work on `https://www.instagram.com/`

## Future Enhancements

- Improve selector strategy for stories/reels edge cases.
- Add finer ad filters with user-defined keywords.
- Add keyboard shortcuts for media actions.
