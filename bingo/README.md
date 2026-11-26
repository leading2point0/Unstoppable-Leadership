# Bingo Caller

Big-screen 75-ball bingo caller. Zero dependencies (Node 18+).

- **Random calls**: all 75 numbers are shuffled with `crypto.getRandomValues` (Fisher-Yates); each number is called once.
- **Board**: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75. Called numbers light up; the latest one pulses.
- **Game pattern** panel with 15 options: Standard (any line), Four Corners, Four Corners + Center, Blackout, T, L, X, Plus, H, U, N, Z, Picture Frame, Inside Square, Diamond, Postage Stamp.
- **Speed**: 2-30 seconds between calls (slider, +/-, or arrow keys). Progress bar shows time to next call.
- **Voice** (optional) announces each call.
- Controls auto-hide after 5 s while running; move the mouse to bring them back.

Display shortcut: F = full screen.

## Phone remote
Open `https://<your-domain>/control` on a phone: start/pause, call next, speed, game pattern, voice on/off, 4 announcer voices, new game.
The TV (`/`) is display-only. The server runs the game and timer, so phone and TV always match. One game per deployment, kept in memory
(a restart or redeploy starts a fresh game). Run a single instance.

Set **`BINGO_PIN`** (service variable) so only people with the PIN can use `/control`.

## Voices
The announcer speaks on the display device using its built-in browser voices: Female 1/2 and Male 1/2 map to the first two female and male
English voices installed there (Microsoft Edge on Windows has the best: Jenny, Aria, Guy, Davis). Click once on the display page to allow sound.

## Run locally
    cd bingo && BINGO_PIN=1234 npm start     # TV: http://localhost:3000   phone: /control

## Deploy on Railway
New service from this repo -> Settings -> **Root Directory: `/bingo`** -> Generate Domain. Health check: `/healthz`.
