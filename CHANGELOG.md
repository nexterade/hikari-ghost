# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com/); versions follow [SemVer](https://semver.org/).

## [1.2.0] - 2026-12-30

### Fixed
- A chat showed its title but no messages when a list had a blank line between items. A message that cannot be formatted is now shown as plain text.

### Added
- Back button while reading a chat or search results.
- Vibration on tap: off, light, medium or strong (Settings, Layout).

### Changed
- Default look is Neon with Waves. Icons use the neon color.

## [1.1.0] - 2026-12-30

No terminal needed, and the look of HIKARI ./DESK.

### Added
- The page reads exports by itself: pick the zip (or the unpacked files) and it is parsed in the browser.
- `ghost.html`, the whole app in one file, built with `python build.py`.
- Sidebar (files, chat titles, open tabs, history), tabs, Home dashboard, bottom bar on phones, action button, main menu, Settings pages, themes and accents, paper and animated backgrounds, fonts.
- Opened exports are remembered on the device (can be turned off under Settings, Privacy).
- Drag and drop, and Open folder where the browser can.

### Changed
- `ghost.py` is optional. It now only serves the page and reads your files for it; it no longer parses them.
- Android app: has a file picker, and saves attachments through the app.

### Removed
- `chats.py`: the export parser is now `export.js`.
- The `/api/chats`, `/api/chat`, `/api/chatfind` and `/api/chatfile` routes of the server.

## [1.0.0] - 2026-12-30

First release. The ChatGPT export reader from HIKARI ./DESK 1.31.0 as its own small app.

### Added
- Exports are found near the start folder (zip or unpacked), with a folder browser for the rest.
- Chat list by month, chat bubbles, code blocks with Copy, copy a whole message.
- Search words across all chats and jump to the message.
- Pictures, audio and attached files from the export.
- Dark, light and auto theme; text size.
- Read-only local server, Termux, Linux, macOS and Windows launchers, and an Android app project.
