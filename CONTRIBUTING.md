# Contributing

1. Fork the repo and create a branch: `git checkout -b fix/short-description`.
2. `npm install`, make your change, then run `npm run check` (lint + tests).
3. Load `extension/` unpacked in Chrome and test on instagram.com.
4. Open a pull request describing what changed and how you tested it.

Guidelines:

- Keep `src/content/diff.js` free of browser APIs so it stays unit-testable, and add tests for logic changes.
- Every user-facing string goes in `extension/_locales/*/messages.json` (both `en` and `ru`).
- Never use `innerHTML` with data from Instagram; build DOM nodes with the `h()` helper.
- Do not add requests to any host other than `www.instagram.com`.
