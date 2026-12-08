<script setup lang="ts">
// The solar system at galaxy mode's scale, seen from straight above: everything out to
// Neptune fits on a 9 cm cookie. Orbits are drawn to scale on the cookie (the cookie's edge is
// just past Neptune's orbit); planets sit where they are right now, enlarged so you can see them.
// With `light`, a pulse of sunlight spreads from the Sun to the edge.
import { computed } from 'vue'
import { BODY_BY_ID, type BodyId } from '../data/bodies'
import { state } from '../state'

const props = withDefaults(defineProps<{ size?: number; light?: boolean; labels?: boolean }>(), {
  size: 240,
  light: false,
  labels: false,
})

const PLANETS: BodyId[] = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
const C = 130
const COOKIE_R = 122
/** Neptune's orbit sits a little inside the cookie's edge. */
const NEPTUNE_R = 110
const scale = NEPTUNE_R / BODY_BY_ID.neptune.meanDistanceKm

/** A small seeded random generator, so the cookie is the same every time. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), a | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cookie = (() => {
  const r = rng(9)
  // A slightly lumpy edge.
  const edge = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2
    const rad = COOKIE_R + Math.sin(a * 5 + 1) * 1.6 + Math.sin(a * 11) * 1.1 + (r() - 0.5) * 1.6
    return `${(C + rad * Math.cos(a)).toFixed(1)},${(C + rad * Math.sin(a)).toFixed(1)}`
  }).join(' ')
  const chips = Array.from({ length: 15 }, () => {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * (COOKIE_R - 16)
    const s = 5 + r() * 6
    const pts = Array.from({ length: 7 }, (_, k) => {
      const t = (k / 7) * Math.PI * 2
      const rr = s * (0.7 + r() * 0.5)
      return `${(C + d * Math.cos(a) + rr * Math.cos(t)).toFixed(1)},${(C + d * Math.sin(a) + rr * Math.sin(t) * 0.85).toFixed(1)}`
    })
    return pts.join(' ')
  })
  const specks = Array.from({ length: 70 }, () => {
    const a = r() * Math.PI * 2
    const d = Math.sqrt(r()) * (COOKIE_R - 6)
    return { x: C + d * Math.cos(a), y: C + d * Math.sin(a), r: 0.6 + r() * 1.2, dark: r() < 0.55 }
  })
  return { edge, chips, specks }
})()

const planets = computed(() =>
  PLANETS.map((id, i) => {
    const b = BODY_BY_ID[id]
    const orbit = b.meanDistanceKm * scale
    const p = state.positions?.[id]
    const a = p ? Math.atan2(p.y, p.x) : i * 1.9
    return { id, orbit, x: C + orbit * Math.cos(a), y: C - orbit * Math.sin(a), color: b.color, r: i < 4 ? 1.6 : 2.6 }
  }),
)

const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
</script>

<template>
  <svg
    class="cookie"
    :width="props.size"
    :height="props.size"
    viewBox="0 0 260 260"
    role="img"
    aria-label="The solar system out to Neptune, drawn on top of a cookie, seen from above"
  >
    <defs>
      <radialGradient id="cookie-dough" cx="45%" cy="40%" r="65%">
        <stop offset="0%" stop-color="#e2b26a" />
        <stop offset="65%" stop-color="#cf9548" />
        <stop offset="100%" stop-color="#a8662a" />
      </radialGradient>
      <radialGradient id="cookie-sun" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fff6d8" />
        <stop offset="35%" stop-color="#ffd27a" />
        <stop offset="100%" stop-color="rgba(255,179,71,0)" />
      </radialGradient>
      <filter id="cookie-shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#000" flood-opacity="0.5" />
      </filter>
    </defs>
    <polygon :points="cookie.edge" fill="url(#cookie-dough)" stroke="#8a4f1f" stroke-width="2" filter="url(#cookie-shadow)" />
    <circle
      v-for="(s, i) in cookie.specks"
      :key="'s' + i"
      :cx="s.x"
      :cy="s.y"
      :r="s.r"
      :fill="s.dark ? 'rgba(120,70,25,0.45)' : 'rgba(255,230,170,0.5)'"
    />
    <polygon v-for="(c, i) in cookie.chips" :key="'c' + i" :points="c" fill="#4a2a17" stroke="#331c0f" stroke-width="0.8" />

    <!-- Orbits, to scale -->
    <circle
      v-for="p in planets"
      :key="'o' + p.id"
      :cx="C"
      :cy="C"
      :r="p.orbit"
      fill="none"
      stroke="rgba(255,255,255,0.75)"
      stroke-width="0.7"
    />

    <!-- Sunlight spreading out: 4 hours to the edge in real life -->
    <template v-if="props.light">
      <circle v-if="!reduceMotion" :cx="C" :cy="C" r="0" fill="rgba(255,226,140,0.18)" stroke="#ffe08a" stroke-width="2">
        <animate attributeName="r" from="0" :to="NEPTUNE_R" dur="4s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="1;1;0.2" keyTimes="0;0.85;1" dur="4s" repeatCount="indefinite" />
      </circle>
      <circle v-else :cx="C" :cy="C" :r="NEPTUNE_R" fill="none" stroke="#ffe08a" stroke-width="2" stroke-dasharray="4 4" />
    </template>

    <circle v-for="p in planets" :key="'p' + p.id" :cx="p.x" :cy="p.y" :r="p.r" :fill="p.color" stroke="#1a1208" stroke-width="0.6" />
    <circle :cx="C" :cy="C" r="7" fill="url(#cookie-sun)" />
    <circle :cx="C" :cy="C" r="1.6" fill="#fff6d8" />

    <template v-if="props.labels">
      <text :x="C" :y="C + NEPTUNE_R - 5" class="cookie__label" text-anchor="middle">Neptune's orbit</text>
      <text :x="C" :y="C - 12" class="cookie__label" text-anchor="middle">Sun</text>
    </template>
  </svg>
</template>
