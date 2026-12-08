# Put the Sun Here

**[putthesunhere.com](https://putthesunhere.com)**

The solar system at 1 to 1 billion, on a real map. Put a 1.39 m Sun anywhere on Earth and see where the planets are today, at their true distances: Earth is a marble 150 m away, Neptune is 4.5 km out, and the nearest star would be one lap around the whole planet.

Then shrink everything another 100,000 times. In galaxy mode the solar system is a 9 cm cookie and the Milky Way, at 1 to 100 trillion, bends over the curve of the Earth.

## What's in it

- **Real positions, live.** Every planet sits where it really is right now (via [astronomy-engine](https://github.com/cosinekitty/astronomy)), moving in real time, with a time bar to speed up or scrub ±100 years.
- **True distances, findable sizes.** Distances are always to scale. Bodies are drawn enlarged so you can find them, with a toggle for their true size.
- **Everyday comparisons.** Each body's card has a small 3D scene: the Sun is a ping-pong table, Earth a marble, Jupiter a grapefruit.
- **Add to the map.** Voyager 1 and 2, Parker Solar Probe, New Horizons and other spacecraft, dwarf planets, comets, interstellar visitors, the heliosphere, light-time rings and the Oort cloud, from NASA JPL data.
- **Galaxy mode.** A procedural Milky Way wrapped over the globe, with nearby stars, nebulae, the black hole at the center and the Magellanic Clouds at their true distances.
- **Shareable.** The URL holds the whole state. No accounts, no database, no API keys.

## Running it

You need Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:5173
```

Other scripts:

```bash
npm test           # unit tests (vitest): the scale, comparisons, positions, geometry
npm run typecheck
npm run lint
npm run build      # typecheck + production build into dist/
```

The map needs a browser with WebGL2.

## Contributing

Contributions are welcome: bug fixes, better visuals, new objects, sharper facts. Start with [CONTRIBUTING.md](CONTRIBUTING.md). [AGENTS.md](AGENTS.md) is the design and engineering guide: the decisions behind the site, how the code fits together, and the things that are easy to get wrong.

## Credits

- Map © [OpenFreeMap](https://openfreemap.org), © [OpenMapTiles](https://openmaptiles.org), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors
- Place search by [Photon](https://photon.komoot.io) (Komoot)
- Planet textures and the Earth cloud map: [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (clouds resized)
- Pluto: the [New Horizons color mosaic](https://science.nasa.gov/resource/pluto-global-color-map/) (NASA/JHUAPL/SwRI, PIA11707). The unmapped region near Pluto's south pole fades to a neutral color.
- Planet positions: [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT)
- Spacecraft, dwarf planet, comet and interstellar positions: [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and the [JPL Small-Body Database](https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html)
- Spiral arms after Reid et al. (2019), simplified

## License

The code is [MIT](LICENSE). Third-party assets keep their own licenses, listed above.
