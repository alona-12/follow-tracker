# Follow Tracker

A Chrome extension that shows **who unfollowed you**, **who followed you** and **who doesn't follow you back** on Instagram.

It runs entirely in your browser, using the Instagram session you are already logged in to. No password, no server, no analytics.

<p>
  <img src="docs/screenshots/light.png" width="300" alt="Panel, light theme">
  <img src="docs/screenshots/dark-ru.png" width="300" alt="Panel, dark theme, Russian UI">
</p>

> **Status:** early version. The comparison logic is unit-tested and the UI is tested against mocked responses. The Instagram endpoints it relies on are undocumented and can change without notice. See [Limitations](#limitations).

## Features

- Unfollowers and new followers since your previous check
- People you follow who don't follow you back, and followers you don't follow back
- A dated history of every unfollow and new follower
- Cartoon dog avatars drawn locally: each account always gets the same dog, and no profile pictures are downloaded
- Draggable panel that minimizes to a small bubble; Esc closes it
- Search, light and dark theme, English and Russian UI (follows your browser language)
- The number of unfollowers from the latest check shown on the toolbar icon until you open the panel
- Works for your own account, whether it is public or private
- JSON backup of your data

## Install

1. Download `follow-tracker-vX.Y.Z.zip` from [Releases](../../releases) and unzip it
   (or clone this repo and use the `extension/` folder).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped folder.
4. Pin the extension (puzzle icon → pin).

Requires Chrome 116 or newer. Other Chromium browsers (Edge, Brave) should work but have not been tested.

## Usage

1. Log in to instagram.com.
2. Click the extension icon to open the panel.
3. The first check saves a snapshot of your lists. Unfollows show up from the second check on.

Check **at most once a day**. Requests are paced (1.5–3.5 s between pages of 50, plus a longer break every 10 pages) to reduce the chance of Instagram temporarily limiting your account. This lowers the risk; it does not remove it.

## How it works

```
extension/
├── manifest.json            Manifest V3
├── _locales/{en,ru}/        UI strings (chrome.i18n)
├── icons/
└── src/
    ├── background.js        toolbar button and badge
    └── content/             runs on instagram.com, loaded in this order:
        ├── i18n.js          translations, number/date formatting
        ├── storage.js       chrome.storage.local, one record per account
        ├── diff.js          pure comparison logic (unit-tested)
        ├── api.js           paced requests with retry/backoff
        ├── styles.js        panel CSS (inside a closed Shadow DOM)
        ├── dogs.js          deterministic cartoon dog avatars (SVG)
        ├── panel.js         UI rendering
        └── main.js          wiring
```

- Lists are loaded from `/api/v1/friendships/<id>/followers/` and `/following/`, and your username and counts from `/api/v1/users/<id>/info/`. These are undocumented endpoints used by the instagram.com web app. Requests run on the instagram.com page with your existing session cookies.
- Accounts are matched by their permanent numeric ID, not by username, so a renamed account is not reported as an unfollow.
- If a check reports an unusually large drop (more than 30% of followers, and at least 21), the result is treated as a possibly incomplete load and is only saved if you confirm.

## Privacy

- The extension only sends requests to `www.instagram.com`. It does not load profile pictures; avatars are generated locally.
- Your follower lists and history are stored in `chrome.storage.local` on your computer. Nothing is sent to the developer or to any third party.
- Permissions: `storage` and `unlimitedStorage` (to keep snapshots of large accounts), and access to `https://www.instagram.com/*` only.

## Development

```bash
npm install
npm run check    # ESLint + unit tests
npm run build    # dist/follow-tracker-vX.Y.Z.zip
```

After changing code, click ↻ on the extension card in `chrome://extensions` and reload the Instagram tab.

### Releasing

Bump `version` in `extension/manifest.json` (and `package.json`), add an entry to `CHANGELOG.md`, then:

```bash
git tag v1.0.1
git push origin v1.0.1
```

GitHub Actions lints, tests, checks that the tag matches the manifest version, builds the zip and attaches it to a GitHub release.

## Limitations

- Uses undocumented Instagram endpoints. If Instagram changes them, checks will fail until the extension is updated.
- Checking too often, or on very large accounts, can trigger temporary limits from Instagram.
- "Unfollowed" also includes deleted or deactivated accounts and people who blocked you; Instagram does not tell these cases apart.
- Data lives in one browser profile. Use **Download backup** if you clear browser data or switch computers.

## Disclaimer

This project is not affiliated with, endorsed by, or sponsored by Instagram or Meta. Automated access may conflict with Instagram's Terms of Use; use it at your own risk.

## License

[MIT](LICENSE)
