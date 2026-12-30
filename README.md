<p align="center"><img src="icon.svg" alt="" width="96"></p>
<h1 align="center">HIKARI ./GHOST</h1>
<p align="center">Read your ChatGPT export on your own device.</p>
<p align="center">
  <img src="https://img.shields.io/badge/version-1.2.0-ff2a93?style=flat-square" alt="version 1.2.0">
  <img src="https://img.shields.io/badge/license-MIT-ff2a93?style=flat-square" alt="MIT">
</p>

A data export can be hundreds of megabytes, and the `chat.html` inside it struggles on a phone. GHOST reads the zip as it is, right in the browser, and only draws the chat you open. No terminal, no server, no upload.

| Home | Chats | One chat | Search |
|---|---|---|---|
| ![Home](docs/home.png) | ![List of chats](docs/list.png) | ![A chat](docs/chat.png) | ![Search results](docs/search.png) |

*Screenshots use made-up example data.*

## Get your export

In ChatGPT: **Settings, Data controls, Export data**. The link arrives by email. Save the zip in your Download folder; there is no need to unpack it.

## Quick start (no terminal)

1. Download **`ghost.html`** from [Releases](https://github.com/nexterade/hikari-ghost/releases).
2. Open it in your browser (Chrome, Edge, Firefox or Safari, from 2023 or newer).
3. Tap **Open export** and pick the zip.

The same page works from any static host, such as GitHub Pages: nothing is sent anywhere. On Android there is also the [app](android/README.md).

## Optional: local server

With Python, the page can also browse your folders and find exports, so you do not have to pick the file again.

```sh
pkg install python && termux-setup-storage   # Android (Termux), once
sh install.sh                                # adds the `hikari-ghost` command
hikari-ghost                                 # or: hikari-ghost ~/Downloads/export.zip 9000
```

**Linux** `sh start-linux.sh` · **macOS** double-click `start-mac.command` · **Windows** double-click `start-windows.bat`, or drop the export zip on it.

## What you see

- A Home screen, a sidebar with chat titles, open chats as tabs, and the history of opened exports.
- Chats by month, newest first. The bar at the bottom searches all of them and jumps to the message.
- Pictures, audio and attached files. In the Android app, files are saved to `Download/HikariGhost`.
- Only the version of a chat that was on screen; hidden prompts, reasoning and tool calls are left out.
- Themes, accents, paper or animated backgrounds and fonts, as in [HIKARI ./DESK](https://github.com/nexterade/hikari-desk).

## Privacy

- The export is read inside your browser. Nothing is uploaded and no script, font or picture is loaded from the web. A link leaves your device only when you tap it.
- To reopen quickly, the **text** of opened chats is kept in this browser. Turn it off or erase it under Settings, Privacy.
- The optional server only reads, and listens on `127.0.0.1`.
- HTML in messages is shown as text.

See [SECURITY.md](SECURITY.md).

## Limits

- Made for the ChatGPT export format (`conversations*.json`). Other services are not supported.
- All conversation text is held in memory while open; a very large history may be too much for an old phone.
- After a reload, pick the export again to see its attachments (not needed with the server).
- Password-protected zips do not open.

## Development

```sh
python -m unittest discover -s tests -v
node --test tests/test_export.mjs tests/test_md.mjs
python build.py          # rebuilds ghost.html after any change to the page
```

| File | What it does |
|---|---|
| `export.js` | reads the zip and the export format |
| `app.js`, `md.js`, `core.js`, `index.html`, `app.css` | the page |
| `look.js`, `desk.css`, `fonts/` | the look, taken from HIKARI ./DESK |
| `ghost.py` | optional read-only local server |
| `android/` | Android app around the same files |

## License

[MIT](LICENSE). Notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Not affiliated with or endorsed by OpenAI.
