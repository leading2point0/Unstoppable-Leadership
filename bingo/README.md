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

## Celebrations, sound effects and sayings
From the phone: BINGO! / HOUSE! / WINNER! (full-screen confetti + fanfare + applause + optional winner name, pauses the game), 8 sound effects
(synthesized in the browser, no audio files), 12 spoken/captioned sayings, and a switch that adds the traditional nickname to each call
(e.g. "B 22, Two little ducks"). Edit the lists in `public/shared.js` (`NICK`, `SAYINGS`, `SOUNDS`).

## Players (v2): scan, sign up, play on their phones
- The TV shows a QR code (and short link) to `/play`. Players enter name + email, optionally take a selfie (resized to a 256 px JPEG in the browser) and tick a consent box.
- They get a random 5x5 card and **tap the numbers themselves**. A small yellow dot hints that a number has been called; only numbers that were both called and tapped count.
- The TV shows each player's photo and first name. **Emails never reach the TV or the public state**; the host sees them on `/control` (needs `BINGO_PIN`).
- The BINGO button lights up when the card matches the pattern. The server re-checks the card against the numbers actually called, pauses the game, celebrates on the TV with the winner's photo, and the host taps Confirm or Not a winner.
- New game = new cards for everyone. **End event & delete all player data** wipes players, photos, emails and winners. Everything is in memory only; a restart also clears it. Limits: 100 players, 12 sign-ups/min per connection.

## Showing it on a Roku
Roku cannot open a web page by itself. Open the display page on a laptop or phone and use Roku screen mirroring / Miracast / AirPlay (Settings > System > Screen mirroring on the Roku), or connect a laptop by HDMI. A native Roku channel (BrightScript) is possible as a later phase.

## Voices
The announcer speaks on the display device using its built-in browser voices: Female 1/2 and Male 1/2 map to the first two female and male
English voices installed there (Microsoft Edge on Windows has the best: Jenny, Aria, Guy, Davis). Click once on the display page to allow sound.

## Run locally
    cd bingo && BINGO_PIN=1234 npm start     # TV: http://localhost:3000   phone: /control

## Deploy on Railway
New service from this repo -> Settings -> **Root Directory: `/bingo`** -> Generate Domain. Health check: `/healthz`.
