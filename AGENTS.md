# Put the Sun Here

A one-page site that shrinks the solar system to **1 to 1 billion** and lays it on a real map. A visitor puts a 1.39 m Sun at any address or lat, lng, and every planet lands where it really is today, at its true distance. Earth is a 1.27 cm marble 150 m away, Neptune is 4.5 km out, and the nearest star would be a lap around the whole Earth.

Live at <https://putthesunhere.com>. Open source under the MIT license at [github.com/nathanbarrett/putthesunhere](https://github.com/nathanbarrett/putthesunhere); see [CONTRIBUTING.md](CONTRIBUTING.md) for how to help. This file is the project's design and engineering guide, for people and coding agents alike.

## Decisions that are settled

These were worked through with the maintainer ([@nathanbarrett](https://github.com/nathanbarrett)). To change one, open an issue and discuss it first.

| Decision | What it is |
| --- | --- |
| Scale | Fixed **1 : 1,000,000,000**. 1 m on the map = 1 million km. Users can't change it. |
| Sizes vs distances | Distances are always true. Bodies are drawn **enlarged so they can be found** (a fixed size on screen, capped so they never swallow a neighbor's orbit), with a **True size** toggle. The UI says when they're enlarged. |
| Positions | Each body sits where it **really is right now** (astronomy-engine), moving live, with a time bar: speeds from live to 1 year/s and a ±100-year scrub. |
| Height | The whole system floats **7 m up** (`PLANE_HEIGHT_M` in `scene/SpaceLayer.ts`), just above most one-story buildings (OpenMapTiles gives those 4–5 m; two stories are ~8 m, so rings pass behind them). Bodies are centered on the plane; an enlarged body bigger than that rests on the ground. |
| Orientation | The ecliptic plane lies flat, level with the ground. +x (the March equinox direction) points **east**, ecliptic north is up, so planets orbit **counterclockwise** seen from above. That is the default; visitors can turn the whole system clockwise around the Sun (`state.rotation`, degrees) with the Rotate dial (drag, Shift-drag for 10× finer, ±0.1/1/10° nudges, exact entry) or right-click → "Point Earth/the selected planet here". Every position goes through `planeToLngLat` in `lib/geo.ts`, which applies it. |
| Map | MapLibre GL + OpenFreeMap's dark style (free, no key), with 3D buildings swapped in for flat footprints. No Google, no Mapbox, no keys anywhere. |
| The Sun | An animated three.js shader (granulation, dark sunspots, limb darkening, glow) on the orbital plane. It lights the scene instead of casting a shadow: a warm pool of light on the ground, and each planet's day side faces it. A ghost of it shows through buildings. |
| First visit | The Sun starts on the lawn just east of the Washington Monument. No location prompt on load. Without a shared `?at=`, a first visit pulses the search box with an invitation to put the Sun somewhere the visitor knows ("Use my location", "Search a place", "Not now"); moving the Sun any way, or "Not now", ends it for good (`localStorage` `putthesunhere:place-seen`). After that, visitors with a mouse or trackpad get a short, skippable controls guide (`ControlsGuide`: the three main mouse controls, then more moves, then the keyboard) once; `localStorage` key `putthesunhere:controls-seen` remembers it, and the mouse icon in the header reopens it. |
| Moving the Sun | Search (Photon), "use my location", typed `lat, lng`, or right-click / long-press the map. |
| Sharing | The URL is the whole state: `?at=lat,lng` and `&t=<ISO date>` when not live, `&rot=<deg>` when turned, `&show=<ids>` for added objects, `&view=galaxy` in galaxy mode. No database, no server code. |
| Cards | Each body card has a small 3D stage (`scene/compare/`): the textured body beside its everyday object, modeled in three.js at the same scale, soft shadows, drag to look around. No "walk there" link (removed on request). Sun, 8 planets, Moon, Pluto; the asteroid and Kuiper belts; and "Beyond the map" cards for Proxima Centauri (with the globe lap animation) and the Milky Way. |
| Add to map | Opt-in objects (the "＋ Add to map" panel): spacecraft (Voyager 1 and 2, New Horizons, Pioneer 10 and 11, Parker Solar Probe, Solar Orbiter, Europa Clipper, JUICE, Psyche, Lucy, the Tesla Roadster), dwarf planets (Ceres, Eris, Makemake, Haumea, Sedna), comets (Halley, Hale-Bopp), interstellar visitors (ʻOumuamua, 2I/Borisov, 3I/ATLAS), and regions (heliosphere, light-time rings, AU rings, Oort cloud). Not offered: JWST/SOHO/ISS and near-Earth asteroids. |
| Off-plane objects | Everything, planets included, is **folded onto the plane at its true distance** in its own direction (`foldToPlane`); cards say how far above or below the plane it really is. |
| Galaxy mode | A second scale, **1 : 100 trillion** (a light-year is 94.6 m), opened with "✦ Milky Way". The map switches to the globe and a procedural three.js Milky Way (stars, glow, dust, pink star-forming knots; arms after Reid et al. 2019, simplified) is **wrapped over the Earth** around its center, keeping distances from the center true (the rim comes out ~9% short). The center lies in Sagittarius (ecliptic longitude 266.8°), almost due south of the Sun at rotation 0: from Washington it lands in the Caribbean. Landmarks (nearby stars, nebulae, Sagittarius A*, the Magellanic Clouds) keep their true distance and galactic longitude; Andromeda is card-only, too far for the planet. Approximate on purpose: the feel of the scale matters more than exact shapes. Entering it opens a four-step walk-through (`GalaxyIntro`): why everything shrinks another 100,000×, the solar system as a 9 cm cookie (`CookieSystem`, orbits to scale), light taking ~4 h to cross the cookie, and a just-for-fun guess at the galaxy's size, ending in "Show me the Milky Way". A shared galaxy link opens with it on top; "Why so small?" reopens it. The cookie stays on the galaxy cards. |
| Not yet | Moons other than ours. |
| Stack | Vite + Vue 3 + TypeScript, served as static assets by a Cloudflare Worker. Not the Edge-Vue template: there is no API and no database. |

## How the code fits together

```
src/
  data/bodies.ts        Every body's real numbers (NASA fact sheets), comparison object, facts.
  lib/scale.ts          The scale and unit conversions. The one place SCALE lives.
  lib/ephemeris.ts      astronomy-engine → positions in model meters on the ecliptic plane.
  lib/geo.ts            Meters ↔ lng/lat around the Sun, great circles, lat/lng parsing.
  lib/format.ts         Human-friendly lengths, distances, durations.
  lib/url.ts            Reading and writing the share link.
  lib/tables.ts         JPL position tables: loading, Hermite interpolation, trails; orbit outlines from elements.
  data/extras.ts        The opt-in objects and regions: names, colors, facts, ring radii.
  data/smallBodies.json Orbital elements and sizes from JPL's Small-Body Database (generated).
  map/Extras.ts         Opt-in objects on the map: positions per frame, trails, orbits, rings, labels, Oort cloud.
  data/galaxy.ts        Galaxy mode's numbers: the center's direction, the arm model, the landmarks.
  lib/galaxy.ts         The procedural galaxy (seeded, so it's the same every visit) and how it's wrapped onto the globe.
  scene/GalaxyLayer.ts  MapLibre custom layer drawing the galaxy as instanced three.js sprites on the globe.
public/ephem/           JPL Horizons tables, one per object (generated, loaded only when shown).
scripts/fetch-ephemerides.mjs  Regenerates public/ephem/ and smallBodies.json from JPL. Rerun to refresh predictions.
  state.ts              The shared reactive state (Sun position, clock, selection, modes).
  map/SolarMap.ts       The map: style, orbit/belt paths, labels, the clock loop, camera, the lap.
  scene/SpaceLayer.ts   MapLibre custom layer drawing the Sun, planets, orbit rings and belts with three.js.
  scene/guides.ts       Screen-space ribbon lines (with near-plane clipping) and belt fills for the rings.
  scene/materials.ts    Shaders: the Sun, its glow, the ground light.
  scene/saturnRings.ts  Saturn's ring geometry, shared by the map and the card stage.
  scene/compare/        The card stage: CompareScene (renderer, lights, camera) and objects (marble, pea, citrus, ping-pong table…).
  services/photon.ts    Place search and reverse lookup (photon.komoot.io).
  components/           Vue UI: SearchBox, TimeBar, RotationControl, ControlsGuide, InfoCard, CompareArt, ExtrasPanel, ExtraCard, GalaxyCard, GalaxyIntro, CookieSystem.
public/textures/        Planet textures, Solar System Scope, CC BY 4.0 (credited in the map attribution).
```

Things that are easy to get wrong:

- **Raised rings.** MapLibre line layers can't leave the ground, so orbits and belts are three.js ribbons in SpaceLayer. Their paths come in as lng/lat (via `planeToLngLat`) so they line up with the bodies exactly. Labels are offset to sit under the floating body (`drawnPx`), and `flyToBody` aims at the ground point behind the body along the line of sight; `flyTo` ignores `elevation`.
- **Precision.** SpaceLayer moves the render origin to the map center every frame and works in meters. Don't switch to absolute mercator coordinates: a 1.27 cm marble at full zoom needs that.
- **three.js camera.** MapLibre's matrix is the whole camera transform, so three's view matrix is the identity. Use Lambert (diffuse) materials for planets. Anything that needs the view direction takes `uCameraPos` as a uniform, as the Sun shader does.
- **MapLibre 6 worker.** It loads its tile worker as a module worker by URL. `SolarMap.ts` imports it with `?worker&url` and calls `setWorkerUrl`, and `vite.config.ts` sets `worker.format: 'es'`. Without both, the map is blank.
- **Labels** are HTML markers. MapLibre sets an inline opacity on markers, so `.is-hidden` uses `!important`.
- **Opt-in objects.** Positions come only from JPL data baked into the repo, never fetched from JPL at runtime. Tables are thinned so Hermite interpolation stays within 1,500 km of JPL; tests in `src/lib/tables.test.ts` check known moments (Voyager heliopause crossings, Parker's closest pass, Halley's perihelia). Outside a table's span the object is hidden and its card says so. Craft that loop near the Sun cap their trails with `trailYears`. The Oort cloud is too big for the 3D layer and is drawn on the ground with great circles (radius = the scaled distance in km); its outer edge is on the far side of the Earth.
- **Galaxy mode on the globe.** `GalaxyLayer` uses MapLibre's own shader prelude (`args.shaderData`, `projectTileFor3D` with web-mercator positions and the `u_projection_*` uniforms from `defaultProjectionData`) so the same particles sit on the globe zoomed out and on the flat map zoomed in; it recompiles when `shaderData.variantName` changes. It hides what's round the back of the planet with the globe's clipping plane. The disk floats with its true thickness when zoomed out and settles onto the ground as you zoom in; star brightness drops when zoomed out so the disk doesn't burn white. `SpaceLayer` doesn't draw under the globe projection, and the Oort cloud layer is hidden in galaxy mode. Leaving galaxy mode resets the map padding the overview sets.
- **Facts and numbers.** Every number on a card is computed from `data/bodies.ts` and `lib/scale.ts`. Don't hard-code results in text. Tests in `src/lib/lib.test.ts` check the scale, every everyday comparison (within 25%) and the ephemeris against known dates. Fun facts must be checkable against NASA; when unsure, leave a fact out.

## Working on it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # vitest: scale, comparisons, formatting, geo, ephemeris
npm run typecheck
npm run lint
npm run build      # typecheck + production build into dist/
```

Check visual changes in a real browser with WebGL2 (some embedded preview panes have none and show the "needs WebGL2" message). In dev, `window.solar` is the `SolarMap` instance, which helps with debugging (`solar.map.jumpTo(...)`).

## Deploying

- Cloudflare Worker `putthesunhere` on the maintainer's Cloudflare account, static assets only (`wrangler.jsonc`). Deploy with plain `wrangler deploy`. **Never pass `--env`**: it creates a second Worker the domain doesn't point at.
- `.github/workflows/deploy.yml` runs lint, typecheck, tests and build on every PR and push to `main`, then deploys on push to `main`. It needs the repo secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit, no IP filter) and `CLOUDFLARE_ACCOUNT_ID`; without them (as on forks) the deploy step is skipped with a notice. Pull requests only run the checks.
- `putthesunhere.com` and `www.putthesunhere.com` are Worker custom domains (`routes` in `wrangler.jsonc`). The domain is registered through Cloudflare, so DNS and certificates are automatic.

## Third-party services and credits

- Map tiles and style: [OpenFreeMap](https://openfreemap.org), © OpenMapTiles, © OpenStreetMap contributors.
- Geocoding: [Photon](https://photon.komoot.io) by Komoot, fair use. If the site gets busy, put a caching Worker in front of it rather than hammering it.
- Textures: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0. Pluto has no texture; it's drawn as a flat color.
- Positions: [astronomy-engine](https://github.com/cosinekitty/astronomy), MIT.
- Spacecraft, dwarf planet, comet and interstellar positions: [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and the [Small-Body Database](https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html), fetched by `scripts/fetch-ephemerides.mjs`.

## Commits

Never add AI attribution (no `Co-Authored-By` trailers, no "generated with" lines) to commits, PRs or comments in this repo.
