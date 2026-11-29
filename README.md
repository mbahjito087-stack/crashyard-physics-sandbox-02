# crashyard-physics-sandbox-02

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mbahjito087-stack/crashyard-physics-sandbox-02/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/mbahjito087-stack/crashyard-physics-sandbox-02/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

CRASHYARD is a 2D physics sandbox game built for make.fun's "Make the best physics sandbox game" bounty ($100). Build towers, bridges and machines from bouncy balls, wooden crates, planks and heavy wheels, pin pieces in place to hold your machines together, swing a wrecking ball on its crane, and blow it all up with bombs — with a physics engine written from scratch in plain JavaScript (circles, boxes, SAT collision, impulses with friction and restitution, and rod constraints for the wrecker).

Three challenges give free play a goal: knock every red target off the castle, build a tower tall enough to touch the gold star, or bridge the canyon and roll a wheel to the checkered flag. Gravity (Earth, Moon, Zero, Flip) and wind change how everything behaves, and every impact, explosion and win has a synthesised WebAudio sound — no audio files, no network, the whole game is static files under `game/`.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` straight from the folder (a local server is recommended so the module scripts load cleanly).

## Controls

| Key | Action |
| --- | --- |
| 1–9 | Tools: Grab, Ball, Crate, Plank, Wheel, Wrecker, Bomb, Erase, Pin |
| Mouse | Click to spawn, drag to grab and fling, click a bomb to detonate, click a piece with Pin to fix it in place |
| Space / P | Pause |
| G | Cycle gravity (Earth → Moon → Zero → Flip) |
| W | Cycle wind |
| C | Clear the yard |
| D | Build a demo yard |
| M | Toggle sound |

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/` — the playable game as static files: `index.html`, `style.css`, and `src/` (`main.js` boot and loop, `world.js` rules and challenges, `physics.js` the engine, `render.js` drawing, `input.js` mouse and keys, `audio.js` sounds, `shots.js` staged screenshot scenes, `rng.js` seeded random).
- `screenshots/` — four real renders of the game's own code: a tower mid-collapse with a pinned ramp, a wheel crossing the canyon bridge, a bomb going off, and the castle challenge.

---

<sub>Entered on [make.fun](https://make.fun/?ref=2behakk4&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
