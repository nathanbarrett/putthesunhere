# Contributing to Put the Sun Here

Thanks for helping. This is a small static site, so getting started is quick.

## Getting set up

1. Fork the repo and clone your fork.
2. `npm install`, then `npm run dev` and open <http://localhost:5173>.
3. Use a browser with WebGL2 (any recent Chrome, Firefox, Safari or Edge with hardware acceleration on).

In dev, `window.solar` is the map engine, handy in the console (`solar.map.jumpTo({ zoom: 12 })`).

## Before you start

- **Small fixes** (bugs, typos, a wrong number, a visual glitch): just open a pull request.
- **Bigger changes** (a new feature, a new mode, changing how something looks or works): open an issue first so we can agree on the approach. Some decisions are settled on purpose (the 1 to 1 billion scale, the map, no API keys or server code). [AGENTS.md](AGENTS.md) lists them with the reasons.
- Read the "Things that are easy to get wrong" section of [AGENTS.md](AGENTS.md) before touching the map or the 3D layers.

## The rules that keep it trustworthy

- **Numbers are computed, not typed.** Every number on a card comes from `src/data/` and `src/lib/scale.ts`. Don't hard-code a result in text.
- **Facts must be checkable.** Put the source (NASA, JPL, ESA, a paper) in your pull request for any new fact or figure. When unsure, leave it out.
- **No keys, no server.** Everything is served as static files. Data the site needs is baked into the repo (see `scripts/fetch-ephemerides.mjs` for the JPL tables), never fetched from a paid or keyed API at runtime.
- **Credit what you use.** New textures, models or data need a license that allows it, and a credit in README.md and the map attribution.

## Checks

Pull requests run these in CI; run them locally first:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Add or update tests in `src/lib/*.test.ts` when you change the scale, positions or geometry. For visual changes, include a screenshot or short clip in the pull request.

## Pull requests

- Keep each pull request to one change, with a clear description of what and why.
- Write commit messages in plain sentences ("Fix Saturn's ring tilt").
- Pull requests never deploy. Once merged to `main`, the site deploys automatically.

## Reporting bugs and ideas

Use the [issue templates](https://github.com/nathanbarrett/putthesunhere/issues/new/choose). For a bug, the share link from the site (it holds the Sun's spot, the date and what's shown) plus your browser and device make it much easier to reproduce.

By contributing, you agree that your contributions are licensed under the [MIT license](LICENSE).
