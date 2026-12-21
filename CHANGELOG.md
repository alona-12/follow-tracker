# Changelog

All notable changes to this project are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

## [1.1.6] - 2026-12-21

### Fixed

- The profile page is read even when no endpoint gave the username (all rate limited): the Edit profile link in the header shows it is your own profile

## [1.1.5] - 2026-12-21

### Fixed

- Counts are read from the profile header's stat row. Instagram's current layout links the counts to "#", not to /followers/ and /following/, so the header wasn't found and the page description was used, which can differ from the header (358 / 282 against 357 / 278)

## [1.1.4] - 2026-12-21

### Fixed

- On your own profile page the counts are read from the page first, before any request. Instagram's profile endpoints answer HTTP 429 (rate limited) after a few checks in a row
- The username is remembered, so reading the page needs no request
- The console says where the counts came from

## [1.1.3] - 2026-12-21

### Fixed

- Follower and following counts are read from your profile page even when Instagram's profile endpoints refuse the request: from the counts in the profile header, then from the page description
- Profile requests send the www-claim header the Instagram web client sends

## [Unreleased]

### Changed

- Checks are faster: each request asks Instagram for up to 200 accounts instead of 50, so there are fewer requests and fewer pauses. If Instagram refuses the larger size, the check falls back to 100 and then 50

## [1.1.2] - 2026-12-21

### Fixed

- Follower and following counts match the numbers on your Instagram profile, not the size of the lists Instagram returns
- The username and counts are found even when Instagram's profile endpoint refuses the request: the extension tries other endpoints, then reads them from your profile page
- Requests send the CSRF token the Instagram web client sends

## [1.1.1] - 2026-12-06

### Fixed

- Panel no longer jumps: it keeps a fixed height, re-renders its contents in place instead of replacing itself, and plays the entrance animation only once
- Check progress is shown inside the header, so starting a check doesn't push the content down
- Stat numbers line up; the follower change badge no longer adds a line
- Counters use tabular digits so they don't wiggle while loading

## [1.1.0] - 2026-12-06

### Added

- Cartoon dog avatars generated locally, one stable dog per account
- Drag the panel by its header; minimize it to a bubble with the unfollower count
- Esc closes the panel

### Changed

- Profile pictures are no longer downloaded or stored
- Larger rows with an "open profile" hint on hover

## [1.0.0] - 2026-12-06

### Added

- Chrome extension (Manifest V3) with a panel on instagram.com
- Unfollowers, new followers, not-following-back, fans and history views
- Search, light and dark theme, English and Russian UI
- Unfollower count on the toolbar badge
- Confirmation step when a check looks incomplete
- JSON backup export
- One-time import of data saved by the earlier console script
