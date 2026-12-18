# Elves vs Orcs: Defend the Palace of Culture and Science

Day 18 of [Advent of AI Slop](https://advent-of-slop.quesma.com): **Tower defense**.

Play: https://nablaone.github.io/advent-of-slop-18-tower-defense/

A horde of orcs marches on the Pałac Kultury i Nauki in Warsaw. The elves on its terraces have bows and rainbow
arrows. Point at the horde and the elves shoot by themselves. A hit turns an orc into a unicorn, which flies away
happy. Hitting a unicorn turns it back into a very angry orc and costs 50 points. Six elves start, two more join after every wave (up to 24), and orcs come in packs.

3D, cartoon style, made with [three.js](https://threejs.org/). Everything in the scene (palace, elves, orcs,
unicorns, Warsaw) is built from simple shapes in code.

## Sources

- [three.js](https://threejs.org/), the 3D engine (MIT).
- Fonts [Lilita One](https://fonts.google.com/specimen/Lilita+One) and [Nunito](https://fonts.google.com/specimen/Nunito)
  from Google Fonts (SIL Open Font License).
- All models, textures and sounds are made in code. Sounds are synthesised with the Web Audio API.

## How it was made

Built in one session with Claude Code (agent) on Claude Opus 5.5 (model). It wrote the models, game logic and
effects, played the game with a self-aiming test mode in Chrome to tune it, and took the preview picture.
Tokens used: about 250k in total. This is an estimate; the agent has no exact counter.

## Commands

```sh
pnpm install
pnpm dev      # http://localhost:5173/
pnpm build    # typecheck and build to dist/
```
