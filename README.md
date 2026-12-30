<p align="center"><img src="icon.svg" alt="" width="96"></p>
<h1 align="center">HIKARI ./GHOST</h1>
<p align="center">Read your ChatGPT export on your own device.</p>
<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-c5ee34?style=flat-square" alt="version 1.0.0">
  <img src="https://img.shields.io/badge/license-MIT-c5ee34?style=flat-square" alt="MIT">
</p>

A data export can be hundreds of megabytes, and the `chat.html` inside it struggles on a phone. GHOST reads the export where it lies and sends the browser one chat at a time.

| Chats | One chat | Search |
|---|---|---|
| ![List of chats](docs/list.png) | ![A chat](docs/chat.png) | ![Search results](docs/search.png) |

*Screenshots use made-up example data.*

## Get your export

In ChatGPT: **Settings, Data controls, Export data**. The link arrives by email. Save the zip in your Download folder; there is no need to unpack it.

## Quick start

You need Python 3 and a browser. Download the zip from [Releases](https://github.com/nexterade/hikari-ghost/releases) and unpack it, or `git clone https://github.com/nexterade/hikari-ghost`.

**Android (Termux)**

```sh
pkg install python
termux-setup-storage      # once, so your Download folder can be read
sh install.sh
hikari-ghost
```

**Linux** `sh start-linux.sh` · **macOS** double-click `start-mac.command` · **Windows** double-click `start-windows.bat`, or drop the export zip on it.

**Android app (APK)** without Termux: see [android/README.md](android/README.md).

```sh
hikari-ghost                              # looks for exports in shared storage (Termux) or here
hikari-ghost ~/Downloads                  # look in this folder
hikari-ghost ~/Downloads/export.zip 9000  # open this export, on port 9000
```

## What you see

- Exports found up to three folders deep, then a folder browser.
- Chats by month, newest first. The bar at the bottom searches all of them and jumps to the message.
- Pictures, audio and attached files. In the Android app, files are saved to `Download/HikariGhost`.
- Only the version of a chat that was on screen; hidden prompts, reasoning and tool calls are left out.

## Privacy

- The server only reads. It cannot change or delete your files.
- It listens on `127.0.0.1` and the page may only talk to it: no fonts, scripts or pictures are loaded from the web. A link leaves your device only when you tap it.
- HTML in messages is shown as text.

See [SECURITY.md](SECURITY.md).

## Limits

- Made for the ChatGPT export format (`conversations*.json`). Other services are not supported.
- Up to 256 MB of conversation JSON; attachments can be any size.
- Password-protected zips do not open.

## Development

```sh
python -m unittest discover -s tests -v
```

| File | What it does |
|---|---|
| `ghost.py` | local read-only server, export search |
| `chats.py` | reads the export format |
| `app.js`, `md.js`, `app.css`, `index.html` | the page |
| `android/` | Android app around the same files |

## License

[MIT](LICENSE). Notices: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Not affiliated with or endorsed by OpenAI.
