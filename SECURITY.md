# Security

HIKARI ./GHOST is a personal, local tool. Your export holds private conversations: treat it like a password file.

- The page reads your export itself and may load nothing from the web (Content Security Policy). Message text is escaped; attachments that are not pictures or audio are only downloaded, never shown.
- The browser keeps the text of opened chats (IndexedDB). Anyone who can use your browser can read it: turn it off or erase it under Settings, Privacy.
- A page opened as a local file may share that storage with other local HTML files in some browsers. Only open HTML files you trust, or turn the storage off.

For the optional server:

- It listens on `127.0.0.1` only. Do not expose it to a network (no port forwarding, tunnel or reverse proxy): there is **no password**.
- In the Termux and desktop versions, any other app or user **on the same device** can reach it while it runs and read files under the start folder (hidden files excluded), including files that are not exports. Stop it (Ctrl+C) when done, or start it on a narrow folder. The Android app requires a private token.
- It only reads, and paths cannot leave the start folder.

## Reporting a problem

Open a GitHub issue **without your export or any private text**, or use GitHub's private vulnerability reporting if it is enabled on the repository.
