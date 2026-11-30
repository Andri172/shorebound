# shorebound

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Andri172/shorebound/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Andri172/shorebound/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Shorebound** is an original 2D survival game that plays offline in a desktop browser. You wash ashore alone on a seeded island: chop pines and palms, pick berries, pull fibre grass, drink from the pond, and keep four meters — health, hunger, thirst and warmth — alive. Craft a waterskin and a stone axe, raise a campfire and a lean-to, cook meat, sleep through the dark while wolves pace the edge of the firelight, and finally build a signal pyre on the beach and light it to call the rescue ship. Boars charge by day, wolves hunt by night, and the rain is nobody's friend.

Everything is drawn and sounded by the game's own code: a Canvas 2D island with a full day/night cycle and weather, and WebAudio-synthesised chops, splashes, howls and fire crackle. No libraries, no network, no build step — the source is split into one file per job under `game/src/` (world, sky, player, creatures, renderer, audio, input, shots).

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Move with WASD or the arrow keys, gather with E, swing with Space, eat from the pack with 1–6, drink a waterskin with Q, and build with B.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
