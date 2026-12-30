# Jungle Drop Mayhem

Puzzle battle game for Windows, Linux, Steam Deck and Android. The engine is headless: pure JavaScript, no display, deterministic
at 60 ticks per second. The desktop and phone games, CPU, terminal runner and match server all use the same one.
It was called Stack Clash up to 0.21, and Stack Attack before that.

Needs Node.js 20 or newer.

    npm install
    npm start                 play in a desktop window
    npm test                  run the tests
    npm run build             the whole game in one page: dist/jungle-drop-mayhem.html
    npm run sim -- --p1 hard --p2 easy --games 20        matches with no display
    npm run sim -- --p1 medium --p2 medium --watch       watch one in the terminal
    npm run dist:win          Windows installer and zip (run on Windows; `npx electron-builder --win zip` also works from Linux)
    npm run dist:linux        Linux AppImage and tar.gz (run on Linux)
    npm run dist:deck         just the AppImage, for a Steam Deck
    npm run apk               the Android app (see below)

## Automatic builds

Every push to `main` runs the tests and builds the Steam Deck / Linux and Windows versions (`.github/workflows/build.yml`).
Each new version number in `package.json` becomes a release with `Jungle-Drop-Mayhem.AppImage` and `Jungle-Drop-Mayhem-Setup.exe`.
`Stack-Clash.AppImage` and `Stack-Attack.AppImage` are the same file under the game's old names, for installed copies that still
look for them. The save folder and other internal ids also keep the old name, so nobody loses their saves.

## Android

`android/build.sh` packs the page into an app. It signs with the key named by `KEYSTORE`, `KEYSTORE_PASS` and `KEY_ALIAS`.
**That key never goes in this repository, which is public**: whoever has it can make updates that phones accept as ours.
The signed app is built in a private repository instead.

There are two Android versions of the same game. `Extras.java` holds what they do not share:

- **From GitHub** (`android/github`, built by `android/build.sh`, id `game.droprumble`): updates itself with the button in Options.
- **Google Play** (`android/play`, built by Gradle, id `game.jungledropmayhem`): updated by Play, and has ads. Play allows neither the
  button nor its install permission. When an ad may show is in `src/client/ads.js`. Without `ADMOB_APP` and
  `ADMOB_INTERSTITIAL` it shows Google's test ads. Never tap real ads yourself: Google closes accounts for that.

`PRIVACY.md` is the privacy policy both the store page and Options link to. Change it whenever the game starts to keep or send
anything new, along with the Data safety answers in the Play Console. The store texts and pictures are in `android/play/store`.

## Steam Deck

In Desktop Mode, run this in Konsole. It downloads the newest release to `~/Applications` and adds it to Steam:

    curl -fsSL https://raw.githubusercontent.com/GoochMcTaint/Jungle-Drop-Mayhem/main/desktop/install-deck.sh | bash

After that, Options has a **Check for updates** button (`desktop/update.cjs`) that replaces the file and restarts the game.

The game opens fullscreen on a Deck; elsewhere use `--fullscreen` or F11.

## Controls

| | Touch or mouse | Keyboard | Xbox | PlayStation |
| --- | --- | --- | --- | --- |
| Swap | Drag a tile onto its neighbor | Z | A | Cross |
| Rotate the selector | | X | X | Square |
| Power-up | Double tap anywhere | Space | B | Circle |
| Special | Tap the bar under your board | Q | Y | Triangle |
| Raise | Hold the arrow button | Left Shift | RT | R2 |
| Peek at the rival | Hold the eye button (phones) | | | |
| Pause | The button in the corner | Esc | Menu | Options |

The engine knows only drags: one number per tick (`drag` in `src/core/config.js`). Touches are in `src/client/input.js`. The keyboard
and controllers move a selector (`Cursor` in `src/client/keys.js`) whose button turns into the same drag, so every device plays by
the same rules. Players change keys and buttons under Options; `src/client/controls.js` has that page and moves through the menus.

While a controller is in use, mouse clicks do not count in a match: Steam can send one along with R2 or L2.

Options > Controller says which controllers the game can see. If it finds none on Windows: started from Steam, Steam Input can hide
the controller from Electron 27 and later (electron/electron#45989), so turn it off for the game. On a Legion Go, FPS mode has to be off
and both halves attached, or it stops being one ordinary Xbox controller.

## Two players on one screen

**Versus, Vs. Local Player**, on wide screens only. Each player joins with a controller or one half of the keyboard (`HALVES` in
`src/client/keys.js`). `together` in `main.js` seats them; each has a selector of their own. Nothing they do counts for the
profile. While they play, touch and the mouse do nothing in the match.

## The board and the two layouts

Six wide and thirteen tall everywhere, so difficulty, star goals and the tutorial are the same on every device. `layout()` in
`src/client/render.js` has two arrangements: `sideBySide` when the window is wider than tall, with both boards, the clock between
them and a character on either side, and `upright` for phones, with one board and the rival's a peek away. On short phones tiles
stop shrinking at `TOUCH` and the view follows the stack.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/core/config.js` | Every gameplay number: board size, speeds, attack sizes |
| `src/core/` | Headless engine |
| `src/ai/bot.js` | CPU opponent; the skill table is at the top |
| `src/client/` | Drawing, input, menus |
| `src/client/audio.js` | Synthesized sound effects and music; the songs are note lists at the top |
| `src/themes/` | Everything that belongs to a theme: cast, sprites and backgrounds (see Themes below) |
| `src/shared/lessons.js` | The tutorial: every line, board and goal, in order |
| `src/shared/campaign.js` | Story: order of battles and difficulty curve |
| `src/shared/adventure.js` | Adventure: seven random rivals and the boss, difficulty curve |
| `src/shared/stars.js`, `rank.js` | Stars for a battle's score, and the player's rank |
| `src/shared/perks.js` | Adventure perks: every line, tier and effect |
| `src/client/characters.js`, `pixels.js` | Sprite engine for the theme's characters |
| `src/client/backdrop.js` | Turns a theme's scenery into pixel art |
| `src/client/stage.js` | The title scene, the podium after a match and carved frames |
| `src/client/curtain.js` | The falling blocks between scenes |
| `src/client/title.js` | Screens before a battle: VS splash and the walk to the next rival |
| `src/net/` | Online play, client side |
| `server/` | Match server: lobbies, ratings, skill-based queue, rooms (`hub.js` is the core) |
| `headless/cli.js` | Terminal runner |
| `src/client/input.js`, `keys.js`, `controls.js` | Touch, keyboard and controllers, and the menus they move through |
| `deploy/` | Builds the one-file installer for a hosted server |
| `desktop/main.cjs`, `steam.cjs` | Desktop window, and the player's Steam display name |
| `android/` | The Android app around the page |

## Clear timing

`RULES.timing` in `src/core/config.js` picks the rhythm of a match. `classic` flashes, holds a face and pops
blocks one by one, like the 1996 SNES game. `quick` removes everything in 0.083 s. For online play, the
server and both players must use the same setting.

## Pace

All in `src/core/config.js`: `RISE_PERIODS` (rising speed), `LOW_ROWS` (how short a stack may get before it refills),
`LEVEL_TICKS` (how often it speeds up), `comboPush` and `chainPush` (shoves), `TOP_GRACE_TICKS` (the last chance when a stack
is full or stone lands over the top). `makeRow` in `src/core/board.js` decides how many easy matches new rows contain.

## Power-ups

Their numbers are in `src/core/config.js` under "Power-ups"; how often they arrive is `POWER_ROWS`. The rules are in
`src/core/board.js`, the names in `src/client/sprites.js`, the icons in `src/client/blocks.js` (small) and `icons.js` (large).

## Character abilities

Each playable character has one. Matches fill a meter (combos and chains much faster; stronger abilities have bigger meters) and once it is
full the player sets the ability off by tapping it. The meter cannot be full again for 30 seconds. It does not use a power-up. Mossgrin has none.

| | Ability | Effect on the rival |
| --- | --- | --- |
| Dozer | Nap Time | Asleep for 2 seconds: nothing works |
| Pip | Sticky | 8 tiles in goo, 2 tries each to move |
| Zuzu | Tricky | Their next power-up works for Zuzu instead |
| Tango | Flap Flap | A 2-second scramble |
| Boomer | Stomp | Two stomps, 2.5 seconds apart. Each shoves the stack up a row |
| Prisma | Chameleon | Colors change every half second for 5 seconds |
| Snaps | Roll | The board flips over, stays upside down for half a second and flips back, 3.5 seconds in all. Tiles still follow the finger |
| Jinx | ROAR | Shaking hands: one swap a second for 3 seconds |

The numbers are `ABILITY_*` and those below it in `src/core/config.js`, the rules in `src/core/board.js`, names and text in
`src/shared/abilities.js`, the drawing in `src/client/abilities.js`. A character's `ability` is set in the theme's `cast.js`.

`src/client/pick.js` draws the character select that comes before every game, including the little board where each ability plays.

## Font

`src/client/font.woff2` is Jersey 10 (SIL Open Font License, `font-license.txt`) with three arrows added in the same pixels.
It is only sharp at certain sizes: text drawn on the canvas goes through `textSize` in `render.js`, and the style sheet
rounds to the same steps with `--px`.

## Score

`matchScore` in `src/core/config.js`: 100 for three blocks, 200 for four and so on, times a chain
multiplier (`CHAIN_MULT`: 1, 4, 12, 32, 80, 200, 500, 1000 ...). It never affects play.
Winning a battle quickly multiplies its score, up to 3 times (`speedBonus` in `src/shared/stars.js`). Not in Blitz, which is timed.
The bar and the flying points are in `src/client/score.js`. Story and Adventure add up the battles you win; best runs and best
CPU wins are kept for each difficulty on the player's device.

## Story and Adventure

**Story** is a fixed climb: your seven rivals, then Mossgrin, with a victory scene for each character
(`endings.js` in the theme folder). Lose as often as you like.

**Adventure** is seven random rivals and then Mossgrin. Every win offers three perks to choose from. You have
one life; the Cheat Death perk gives back one lost battle. Runs, and the perks on offer, are saved.

**Mossgrin** ends both. `BOSS_RULES` in `src/shared/campaign.js` makes him the Medium CPU on Easy and the Hard CPU on
Medium. On Hard he is stronger still, and up to three times a battle, at least 8 seconds apart, his rows bring a Petrify
tile: it turns every block on your board to stone, so the first try to move one only cracks it free. Finishing Story on
Hard makes him a playable character (`bossOpen` in `src/shared/unlocks.js`). Nothing in the game says so beforehand.

**Blitz** (`src/shared/blitz.js`) is about points alone. A random rival keeps the pressure on, but
their score is never shown or compared; the one to beat is your own best. Three ways to play: 3 minutes, 5 minutes, or Survival with
three lives. Overflowing clears the board; in Survival it also costs a life. It gets a speed level faster every 12 seconds (`BLITZ_STEP`), up to 18 levels where battles stop at 12.
Hard starts at speed 8.
Best scores are kept for each way and difficulty. Blitz counts toward chain, combo and power-up unlocks, not wins or rank.

**Stars**: a win earns one to three for its score (`src/shared/stars.js`). They are shown after the battle and buy nothing.

**Rank** (`src/shared/rank.js`) runs from Wood 5 to Diamond 1, 100 points a step. A win is worth more on higher
difficulties, for more stars, for longer chains and against Mossgrin; a loss costs a little but never your metal. Easy and
Medium stop at Gold 3, and Diamond 1 needs Mossgrin beaten on Hard. Online matches do not count.

There are 31 perks in 15 lines of one to three tiers (`src/shared/perks.js`). A higher tier is only offered once you own
the one before it. A perk is a sentence and the numbers it changes in `MODS` (`src/core/config.js`), which each board
reads from `board.mods`. To add one, write its line there and draw its icon in `src/client/icons.js`. Perks apply to the
player only and are never used online.

## Scenes and play mats

Each character's Story opens with a scene, has another halfway and a third before Mossgrin; each plays once per run and can be skipped. Rivals have a parting word after a battle. All the words are in `src/themes/jungle/story.js`, what stands on the stage is in `props.js`, and the mat under each character's tiles is in `mats.js`. `src/client/cutscene.js` and `src/client/mat.js` draw them.

## Online play

**Versus, Vs. Online Player** is built around lobbies. A lobby is public (listed) or private (by code), shows both players,
their characters and the score between them, and starts a match when both are ready. They stay together for the next one.
Quick match pairs players by rating instead.

The screens use one of two clients with the same methods and callbacks:

- `src/net/client.js` talks to the match server. One computer runs `npm run server` and everyone connects to it on port 8080.
  A permanent address goes in `src/client/settings.js`. The lobby pages say "not open yet" until there is one.
- `src/net/weirdport.js` lets two people play by code with no server of ours, for testing. It is only in builds made with `LOBBY_GAME`
  and `LOBBY_KEY` set, and stands aside once `SERVER_URL` is set. The key must never be in this repository.
- `src/net/room.js` links two players directly, with no server. It is what the claude.ai page uses.

### For a Steam release

Steam's lobbies replace the server: `RoomClient` runs over anything that provides the small link described at the top of
`src/net/room.js`. For Steam that means `peers` and `presence` from lobby member data (with `g`, the button presses, sent
as network messages instead because it changes 60 times a second), `directory` from Steam's lobby list, and `invite` from
its overlay. Expose it as `desktop.room` in `desktop/preload.cjs` and the lobby screens use it by themselves.
`test/room.test.js` has a stand-in that works that way. It needs a Steam app id, so it is not written yet. The
Steam version should also leave out `desktop/update.cjs`.

### Hosted server

`npm run build:server` writes `dist/install-server.sh`: the match server and the browser version of the game in one
file. On a fresh Debian 13 server, once a web address points at it:

    scp install-server.sh root@SERVER_IP:
    ssh root@SERVER_IP bash install-server.sh play.example.com

Run the same two commands to update; ratings are kept in `/var/lib/stack-attack`. Put `wss://play.example.com` in
`src/client/settings.js` before building the games. Logs:
`journalctl -u stack-attack`. Update the server and the game together whenever `PROTOCOL` changes.

Lobby matches are friendly and unrated. CPUs never appear in lobbies or quick match: with nobody around, quick match offers a CPU match and calls it that. Quick match pairs players by rating, starting at 75 points either way and widening the
longer you wait. Only button presses cross the network: both players and the server run the same match, and the
server decides the winner. Raise `PROTOCOL` in `src/net/protocol.js` whenever game rules change.

Names are the only thing players write that others see. `server/names.js` turns rude ones into "Player". Anyone can report
and block the other player in a lobby or after a match: the two never meet again, and three different reports take the
name away. Players not seen for a year are forgotten.

For a big audience it would still need a database in place of `ratings.json` (replace `FileStore`), reconnecting after a
dropped connection, and defence against bots.

## Themes

A theme is a folder in `src/themes` with five files: `cast.js` (names, lines, stage colors), `art.js` (sprites and
cosmetic anchors, arms and legs), `blocks.js` (the four
blocks and the stone), `scenes.js` (stage backgrounds, foreground plants, the title screen, the path
walked between battles and the Powers page wall) and `endings.js` (each character's Story victory scene). To add Desert or Arctic:

1. Copy `src/themes/jungle` and redraw what is inside. Keep the same exports; give every character a new id.
2. List it in `src/themes/index.js` and `src/themes/art.js`.
3. Set `ACTIVE` to its name. `npm test` checks that nothing is missing.

Character calls are in `voice()` in `src/client/audio.js`, by character id.

## Characters and collectibles

Characters are 40 x 40 pixel art in `src/themes/jungle/art.js`, built with the tools in `src/client/pixels.js`. Bodies are
plain so collectibles can be layered on: `ANCHORS` gives each animal's head, eye and neck positions, so one drawing fits
everybody. The boss has no anchors and wears nothing.

Sprites have 12 rows of headroom (`HEAD`) for tall hats. To add an item: list its id, slot, name and `unlock` in `src/shared/items.js`, then draw it under the same id in
`src/client/wardrobe.js`. It appears in the Collectibles tab, in every battle and to online opponents by itself. 

Everything starts locked. `unlock` says what earns an item: beating enemies, finishing Story (as someone, on a
difficulty, without a loss, or with several characters), a chain, a combo, a score, a winning streak, power-ups used, a
fast win, a comeback, or the tutorial. The choices are listed
at the top of `items.js`, and the text players see is written from them. Progress is counted in `src/shared/unlocks.js` and
kept on the player's device; an item once earned stays earned.

Profile pictures are in `src/shared/pictures.js` (what earns them) and `src/client/pictures.js` (the drawing). They count as
collectibles. `src/client/reveal.js` is what plays when something is earned.
