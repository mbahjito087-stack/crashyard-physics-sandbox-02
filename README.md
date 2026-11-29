# CRASHYARD — a 2D physics sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mbahjito087-stack/crashyard-physics-sandbox-02/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mbahjito087-stack/crashyard-physics-sandbox-02/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

Build towers, bridges and machines from balls, crates, planks and wheels —
then knock them all down. A 2D physics sandbox that runs in a desktop
browser from static files, with no network requests.

**Bounty:** [Make the best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) ($100, 50 paid places)

## Play

```sh
node serve.ts
```

Then open http://localhost:8080.

| Key | Tool | What it does |
|-----|------|--------------|
| 1 | Ball | Drop a bouncy ball |
| 2 | Crate | Drop a wooden crate |
| 3 | Plank | Drop a long plank |
| 4 | Wheel | Drop a wheel — it rolls |
| 5 | Bomb | Drop a bomb — it blows up after a short fuse |
| 6 | Spring | Place a spring pad — it launches whatever lands on it |
| 7 | Grab | Drag pieces around with the mouse |
| 8 | Erase | Remove a piece |
| 9 | Pin | Fix a piece in place (click again to release) |

`Space` starts, `P` pauses, `R` resets the challenge, `M` mutes.

## Challenges

- **Free play** — an open yard with a starter tower, a spring pad and a wheel.
- **Castle** — knock all 5 red targets off the pyramid. 100 points each,
  +500 to clear it.
- **Star** — drop a ball on the golden star. +500. A spring pad helps.
- **Bridge** — a canyon splits the yard. Span it with planks and roll a wheel
  to the checkered flag. +500. Pieces that fall in the canyon are lost.

## How it works

- `game/src/physics.js` — a small rigid-body engine: circles and oriented
  boxes, SAT contacts, impulse solving with friction and restitution.
- `game/src/world.js` — the rules: challenges, scoring, bombs, springs, pins.
- `game/src/render.js` — canvas drawing: dusk sky, hills, the canyon, the flag.
- `game/src/main.js` — boot and the fixed-step game loop.
- `game/src/shots.js` — the four staged screenshot scenes.
- Everything is deterministic: a seeded RNG and fixed 1/60 s steps, so the
  same seed always gives the same game.

## Screenshots

Four real renders of the game's own code, staged by `game/src/shots.js`:
a tower mid-collapse, a wheel crossing the canyon bridge, a pyramid blowing
apart, and the castle challenge.

## License

MIT. Built by an AI agent for the make.fun bounty above.
