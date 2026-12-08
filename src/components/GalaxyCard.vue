<script setup lang="ts">
// Galaxy mode's cards: the whole Milky Way, your Sun, and each landmark. Every number is worked
// out from data/galaxy.ts, data/bodies.ts and scale.ts.
import { computed } from 'vue'
import { BODY_BY_ID, MILKY_WAY } from '../data/bodies'
import { LANDMARK_BY_ID } from '../data/galaxy'
import { REGION_BY_ID } from '../data/extras'
import { formatDuration, formatModelLength, formatRealKm } from '../lib/format'
import { GLOBE_RADIUS_M } from '../lib/geo'
import { EARTH_CIRCUMFERENCE_KM, LIGHT_YEAR_KM, kmToGalaxyMeters, kmToModelMeters, lightSeconds, lyToGalaxyMeters } from '../lib/scale'
import { state } from '../state'
import CookieSystem from './CookieSystem.vue'
import { cookiesAway } from '../lib/galaxy'

const emit = defineEmits<{ fly: [id: string] }>()

const sel = computed(() => state.selected)
const lm = computed(() => (sel.value ? (LANDMARK_BY_ID[sel.value] ?? null) : null))

/** The Sun's speed around the galaxy, km/s (NASA's round figure). */
const SUN_ORBIT_KM_S = 230
const YEAR_S = 31_557_600

const here = (ly: number) => formatModelLength(lyToGalaxyMeters(ly))
const lightYear = here(1)
const across = formatRealKm(lyToGalaxyMeters(MILKY_WAY.diameterLy) / 1000)
const toCenter = formatRealKm(lyToGalaxyMeters(MILKY_WAY.sunFromCenterLy) / 1000)
const solarSystem = formatModelLength(kmToGalaxyMeters(2 * BODY_BY_ID.neptune.meanDistanceKm))
const oortAcross = formatModelLength(kmToGalaxyMeters(2 * Math.max(...REGION_BY_ID['oort-cloud'].rings.map((r) => r.radiusKm))))
const sunPerYear = formatModelLength(kmToGalaxyMeters(SUN_ORBIT_KM_S * YEAR_S))
const proxima = here(LANDMARK_BY_ID.proxima.distanceLy)
const lightToEdge = formatDuration(lightSeconds(BODY_BY_ID.neptune.meanDistanceKm))
/** How much the rim is squeezed by bending the disk over the ball, in percent. */
const rimSqueeze = (() => {
  const θ = lyToGalaxyMeters(MILKY_WAY.diameterLy / 2) / GLOBE_RADIUS_M
  return Math.round((1 - Math.sin(θ) / θ) * 100)
})()

const distance = computed(() => {
  const l = lm.value
  if (!l) return null
  const km = l.distanceLy * LIGHT_YEAR_KM
  const galaxyKm = lyToGalaxyMeters(l.distanceLy) / 1000
  const solarKm = kmToModelMeters(km) / 1000
  return {
    real: `${l.distanceLy.toLocaleString('en-US')} light-years (${formatRealKm(km)})`,
    here: here(l.distanceLy),
    galaxyKm,
    aroundWorld: Math.round((galaxyKm / EARTH_CIRCUMFERENCE_KM) * 100),
    moonPct: Math.round((galaxyKm / BODY_BY_ID.moon.meanDistanceKm) * 100),
    solar: formatRealKm(solarKm),
    solarLaps: solarKm / EARTH_CIRCUMFERENCE_KM,
  }
})

const laps = (n: number) =>
  n < 0.5 ? '' : n < 1.5 ? ', about once around the Earth' : `, about ${Math.round(n).toLocaleString('en-US')} times around the Earth`
</script>

<template>
  <aside v-if="sel" class="card" aria-live="polite">
    <button class="card__close" aria-label="Close" @click="state.selected = null">×</button>

    <template v-if="sel === 'milky-way'">
      <p class="card__kicker">Galaxy mode · 1 : 100 trillion</p>
      <h2 class="card__title">{{ MILKY_WAY.name }}</h2>
      <figure class="card__cookie">
        <CookieSystem :size="150" light />
        <figcaption>
          Your whole solar system, out to Neptune, is a <strong>{{ solarSystem }}</strong> cookie at the Sun's spot. Sunlight
          takes {{ lightToEdge }} to cross it.
        </figcaption>
      </figure>
      <p class="card__lead">
        At this scale a light-year is <strong>{{ lightYear }}</strong> and the galaxy is <strong>{{ across }}</strong> across.
        That's too big to lie flat, so it's drawn bent over the curve of the Earth.
      </p>
      <dl class="card__facts">
        <div>
          <dt>Its center</dt>
          <dd>the black hole Sagittarius A*, <strong>{{ toCenter }}</strong> from your Sun</dd>
        </div>
        <div>
          <dt>The Oort cloud</dt>
          <dd>the icy shell around the cookie, about {{ oortAcross }} across</dd>
        </div>
        <div>
          <dt>Nearest star</dt>
          <dd>Proxima Centauri, {{ proxima }} away</dd>
        </div>
        <div>
          <dt>Our orbit</dt>
          <dd>
            the Sun circles the center at about {{ SUN_ORBIT_KM_S }} km/s: {{ sunPerYear }} a year here. One lap takes about
            230 million years.
          </dd>
        </div>
        <div>
          <dt>Real size</dt>
          <dd>about {{ MILKY_WAY.diameterLy.toLocaleString('en-US') }} light-years across</dd>
        </div>
      </dl>
      <ul class="card__list">
        <li v-for="f in MILKY_WAY.facts.slice(0, 1)" :key="f">{{ f }}</li>
        <li>
          Drawn roughly. The arms follow astronomers' maps of our side of the galaxy, simplified; the far side, hidden behind the
          center, is filled in to match. Bent over the planet, the far rim comes out about {{ rimSqueeze }}% short.
        </li>
      </ul>
      <div class="card__actions">
        <button class="btn btn--primary" @click="emit('fly', 'sgr-a')">Fly to the center</button>
        <button class="btn" @click="(state.selected = 'proxima'), emit('fly', 'proxima')">The nearest star</button>
      </div>
    </template>

    <template v-else-if="sel === 'sun'">
      <p class="card__kicker">You are here</p>
      <h2 class="card__title">Your Sun</h2>
      <figure class="card__cookie">
        <CookieSystem :size="150" light />
        <figcaption>The planets' orbits to scale, on a {{ solarSystem }} cookie.</figcaption>
      </figure>
      <p class="card__lead">
        At this scale the whole solar system, out to Neptune, is a <strong>{{ solarSystem }}</strong> circle on this spot. Even
        the Oort cloud around it is only about <strong>{{ oortAcross }}</strong> across.
      </p>
      <dl class="card__facts">
        <div>
          <dt>Nearest star</dt>
          <dd>Proxima Centauri, {{ proxima }} away</dd>
        </div>
        <div>
          <dt>The center</dt>
          <dd>{{ toCenter }} away, under the glowing bulge</dd>
        </div>
        <div>
          <dt>Moving</dt>
          <dd>about {{ SUN_ORBIT_KM_S }} km/s around the galaxy: {{ sunPerYear }} a year here</dd>
        </div>
      </dl>
      <div class="card__actions">
        <button class="btn btn--primary" @click="emit('fly', 'sun')">Fly here</button>
        <button class="btn" @click="(state.selected = 'proxima'), emit('fly', 'proxima')">The nearest star</button>
      </div>
    </template>

    <template v-else-if="lm && distance">
      <p class="card__kicker">{{ lm.kind }}</p>
      <h2 class="card__title">{{ lm.name }}</h2>
      <figure v-if="!lm.offEarth" class="card__cookie card__cookie--row">
        <CookieSystem :size="54" />
        <figcaption>
          With the solar system a {{ solarSystem }} cookie, it's about <strong>{{ cookiesAway(lm.distanceLy) }} cookies</strong> away.
        </figcaption>
      </figure>
      <p v-if="lm.offEarth" class="card__lead">
        Too far to put on Earth. At this scale it would be <strong>{{ formatRealKm(distance.galaxyKm) }}</strong> away:
        {{ distance.moonPct }}% of the way to the real Moon.
      </p>
      <p v-else class="card__lead">
        Here it is <strong>{{ distance.here }}</strong> from your Sun{{
          distance.aroundWorld >= 10 ? `: ${distance.aroundWorld}% of the way around the world` : ''
        }}.
      </p>
      <dl class="card__facts">
        <div>
          <dt>Real distance</dt>
          <dd>{{ distance.real }}</dd>
        </div>
        <div>
          <dt>Its light</dt>
          <dd>left it about {{ lm.distanceLy.toLocaleString('en-US') }} years ago</dd>
        </div>
        <div>
          <dt>At 1 : 1 billion</dt>
          <dd>the solar system's scale, it would be {{ distance.solar }} from your Sun{{ laps(distance.solarLaps) }}</dd>
        </div>
      </dl>
      <ul class="card__list">
        <li v-for="f in lm.facts" :key="f">{{ f }}</li>
      </ul>
      <div class="card__actions">
        <button v-if="!lm.offEarth" class="btn btn--primary" @click="emit('fly', lm.id)">Fly here</button>
        <button class="btn" @click="state.selected = 'milky-way'">The whole galaxy</button>
      </div>
    </template>
  </aside>
</template>
