# Striker Showdown — make.fun bounty

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/baburousaburo-a11y/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/baburousaburo-a11y/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original five-a-side arcade soccer game, built for the
[make.fun bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
The Crimson Foxes take on the Azure Wolves in a two-half match under the lights —
no real teams, no real players, just football.

## How it plays

- **A proper pitch**: striped grass, centre circle, penalty boxes, corner arcs, two
  goals with nets, and a crowd in the stands that bounces when a goal goes in.
- **5v5 with goalkeepers**: you control the Fox with the gold ring — control switches
  automatically to the Fox nearest the ball, so you are always in the action.
- **Real ball physics**: the ball rolls with friction, bounces off the touchlines
  (arcade rules — no throw-ins to slow the game down), and only a shot beats a
  keeper's dive.
- **Possession, tackling, passing, shooting**: dribble at goal, hold Space to charge
  a shot and aim it with up/down, pass with X or by clicking the pitch, and win the
  ball back with automatic tackles when you press the carrier.
- **AI on both sides**: teammates make support runs, opponents press the ball and
  shoot when they are in range, and goalkeepers hold their line and rush out to
  smother a through ball.
- **A full match**: kickoff → two 90-second halves (the clock runs at match speed,
  00:00 to 45:00 a half) → half-time with ends swapped → full-time, with a goal
  banner and crowd roar every time the net ripples.
- **Sound, synthesized live**: referee's whistle, boot on ball, saves, and a goal
  cheer — all WebAudio, no audio files. **M** mutes.

## Controls

| Input | Does |
| --- | --- |
| WASD / arrow keys | Move your Fox |
| Hold Space, release | Charge then fire a shot (up/down aims it) |
| X, or click the pitch | Pass (click passes toward that spot) |
| Shift | Sprint |
| P / Esc | Pause |
| M | Mute |
| Space / Enter / click | Kick off, start the second half, play again |

## Play it

Static files only — no build step, no network requests:

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Open `game/index.html` in a desktop browser and play.

## Layout

- `main.ts` — the entry program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the kit's `buildDossier`.
- `game/` — the game itself (`index.html` + ES modules under `game/src/`).
- `screenshots/` — three real renders of the game's own code
  (`?shot=start|play|end&seed=1`).
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.
- `serve.ts` — a tiny static server for local play-testing.

Node 22+, standard library only, no dependencies.
