"""Runs ghost.py inside the Android app (called from MainActivity)."""
import os, secrets, threading

import ghost

FIRST_PORT = 8785        # fixed, so the theme and text size stay the same
_running = None


def start(web_dir, root):
    """Start the server once per app process. Returns "port token"."""
    global _running
    if _running:
        return _running
    ghost.APP = os.path.realpath(web_dir)
    ghost.VERSION = ghost.read_version()
    ghost.ROOT = os.path.realpath(root)
    ghost.TOKEN = secrets.token_hex(24)          # other apps on the phone get 403
    for port in range(FIRST_PORT, FIRST_PORT + 20):
        try:
            server = ghost.Server(('127.0.0.1', port), ghost.Handler)
            break
        except OSError:
            continue
    else:
        raise OSError('No free port')
    threading.Thread(target=server.serve_forever, daemon=True).start()
    _running = '%d %s' % (port, ghost.TOKEN)
    return _running
