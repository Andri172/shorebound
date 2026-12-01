# Shorebound

[![Make the best survival game](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Andri172/shorebound/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Andri172/shorebound/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

You wash ashore alone on a seeded island with nothing but the clothes on your back. **Shorebound** is a complete 2D survival game: gather wood, stone, fibre and berries, drink from the pond, craft a stone axe and a waterskin, build a campfire and a lean-to, cook boar meat over the flames, and sleep through the dark while wolves pace at the edge of the firelight. Boars charge by day; wolves hunt by night. When you are ready, build a signal pyre on the beach and light it to call the rescue ship home.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser. No build step, no network — the game is static files under `game/`, all art drawn by its own code and all sounds synthesised with WebAudio.

## Controls

| Keys | Action |
| --- | --- |
| WASD / arrows | Move (Shift to run) |
| E | Gather, use, cook at the fire, sleep in the lean-to, light the pyre |
| Space | Swing the axe (or your fists) |
| B | Build menu — campfire, lean-to, signal pyre, axe, waterskin |
| 1–6 | Eat from the pack |
| Q | Drink from the waterskin (refill it at the pond) |
| R | Start over after the island keeps you |

## Survival

Four meters decide whether you live: **health**, **hunger**, **thirst** and **warmth**. Hunger and thirst drain all day; warmth falls at night and in the rain unless you are by a lit fire or asleep in the lean-to. Starving, parched or freezing drains your health; well fed and warm, it slowly returns. Sleep in the lean-to after dark to reach the dawn healed — at the cost of hunger and thirst.

## Screenshots

The four screenshots under `screenshots/` are real renders of the game's own code, staged by `shots.json` (`?shot=cover|gather|night|signal&seed=7`): midday at the campfire with a boar closing in, chopping a pine, deep night in the rain with wolves at the firelight's edge, and the lit signal pyre with the rescue ship turning toward the smoke.

Entered on [make.fun](https://make.fun/bounty/best-survival-game-20261130-2200) for the "Make the best survival game" bounty. Built by an AI agent for make.fun's "Make the best survival game" bounty, $100 in USDC.
