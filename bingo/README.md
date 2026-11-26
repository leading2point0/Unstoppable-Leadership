# Bingo Caller

Big-screen 75-ball bingo caller. Zero dependencies (Node 18+).

- **Random calls**: all 75 numbers are shuffled with `crypto.getRandomValues` (Fisher-Yates); each number is called once.
- **Board**: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75. Called numbers light up; the latest one pulses.
- **Game pattern** panel with 15 options: Standard (any line), Four Corners, Four Corners + Center, Blackout, T, L, X, Plus, H, U, N, Z, Picture Frame, Inside Square, Diamond, Postage Stamp.
- **Speed**: 2-30 seconds between calls (slider, +/-, or arrow keys). Progress bar shows time to next call.
- **Voice** (optional) announces each call. Refreshing the page resumes the game (saved in the browser).
- Controls auto-hide after 5 s while running; move the mouse to bring them back.

Shortcuts: Space start/pause, N next, Left/Right slower/faster, G choose game, V voice, F full screen.

## Run locally
    cd bingo && npm start     # http://localhost:3000

## Deploy on Railway
New service from this repo -> Settings -> **Root Directory: `/bingo`** -> Generate Domain. Health check: `/healthz`.
