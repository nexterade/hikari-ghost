#!/bin/sh
# Creates the `hikari-ghost` command (Termux, Linux, macOS) -> run once.
cd "$(dirname "$0")" || exit 1
exec "$(command -v python3 || command -v python)" ghost.py --install
