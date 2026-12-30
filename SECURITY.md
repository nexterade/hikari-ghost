# Security

HIKARI ./GHOST is a personal, local tool. Your export holds private conversations: treat it like a password file.

- The server listens on `127.0.0.1` only. Do not expose it to a network (no port forwarding, tunnel or reverse proxy): there is **no password**.
- In the Termux and desktop versions, any other app or user **on the same device** can reach the server while it runs and read exports under the start folder. Stop it (Ctrl+C) when done, or start it on a narrow folder. The Android app requires a private token.
- The server only reads. Paths cannot leave the start folder and hidden files are not served.
- Message text is escaped, attachments that could run scripts are downloaded instead of shown, and the page may not load anything from the web.

## Reporting a problem

Open a GitHub issue **without your export or any private text**, or use GitHub's private vulnerability reporting if it is enabled on the repository.
