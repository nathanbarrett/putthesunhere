<script setup lang="ts">
// The walk-through shown when entering galaxy mode: why everything shrinks again, the solar
// system as a cookie, how long light takes to cross it, and a guess at the galaxy's size.
// Every number comes from data/bodies.ts and scale.ts.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { BODY_BY_ID, MILKY_WAY, PROXIMA } from '../data/bodies'
import { formatDuration, formatModelLength, formatRealKm } from '../lib/format'
import { GALAXY_SCALE, LIGHT_KM_S, SCALE, kmToGalaxyMeters, kmToModelMeters, lightSeconds, lyToGalaxyMeters } from '../lib/scale'
import CookieSystem from './CookieSystem.vue'
import { cookiesAway } from '../lib/galaxy'

const emit = defineEmits<{ done: [] }>()

/** A human hair is roughly this thick, in micrometers. */
const HAIR_UM = 70
/** The contiguous United States, coast to coast, in km. */
const US_WIDTH_KM = 4500

const neptuneKm = BODY_BY_ID.neptune.meanDistanceKm
const shrink = (GALAXY_SCALE / SCALE).toLocaleString('en-US')
const sunBefore = formatModelLength(kmToModelMeters(BODY_BY_ID.sun.diameterKm))
const neptuneBefore = formatModelLength(kmToModelMeters(neptuneKm))
const cookieM = kmToGalaxyMeters(2 * neptuneKm)
const cookie = formatModelLength(cookieM)
const sunUm = Math.round(kmToGalaxyMeters(BODY_BY_ID.sun.diameterKm) * 1e6)
const earthOrbit = formatModelLength(kmToGalaxyMeters(2 * BODY_BY_ID.earth.meanDistanceKm))
const lightUmS = (kmToGalaxyMeters(LIGHT_KM_S) * 1e6).toFixed(0)
const lightToEdge = formatDuration(lightSeconds(neptuneKm))
const proximaM = lyToGalaxyMeters(PROXIMA.distanceLy)
const proxima = formatModelLength(proximaM)
const cookiesToProxima = cookiesAway(PROXIMA.distanceLy)
const galaxyKm = lyToGalaxyMeters(MILKY_WAY.diameterLy) / 1000
const galaxy = formatRealKm(galaxyKm)
const timesUS = (() => {
  const n = Math.round(galaxyKm / US_WIDTH_KM)
  return n === 2 ? 'twice' : `${n} times`
})()

const GUESSES = [
  { id: 'neighborhood', label: 'A neighborhood', verdict: 'Much, much bigger.' },
  { id: 'city', label: 'A city', verdict: 'Much bigger than that.' },
  { id: 'country', label: 'A country', verdict: 'Bigger still.' },
  { id: 'continent', label: 'A continent', verdict: 'Yes, and then some.' },
] as const

const step = ref(0)
const LAST = 3
const guess = ref<string | null>(null)
const verdict = computed(() => GUESSES.find((g) => g.id === guess.value)?.verdict ?? '')

function next() {
  if (step.value < LAST) step.value++
  else emit('done')
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('done')
  else if (e.key === 'ArrowRight' && step.value < LAST) step.value++
  else if (e.key === 'ArrowLeft' && step.value > 0) step.value--
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
    <div class="intro__panel">
      <button class="intro__skip" @click="emit('done')">Skip</button>

      <template v-if="step === 0">
        <p class="intro__kicker">Galaxy mode · step 1 of 4</p>
        <h2 id="intro-title" class="intro__title">Shrinking everything again</h2>
        <div class="intro__scales">
          <span>1 : 1,000,000,000</span>
          <span class="intro__arrow">→</span>
          <span class="intro__scale--new">1 : 100,000,000,000,000</span>
        </div>
        <p>
          So far you've seen the solar system at 1 to 1 billion: a {{ sunBefore }} Sun with Neptune {{ neptuneBefore }} away.
          At that scale the nearest star is a lap around the Earth, and the Milky Way wouldn't fit on the planet at all.
        </p>
        <p>
          To fit the whole galaxy on the Earth, we shrink everything another <strong>{{ shrink }} times</strong>.
        </p>
      </template>

      <template v-else-if="step === 1">
        <p class="intro__kicker">Galaxy mode · step 2 of 4</p>
        <h2 id="intro-title" class="intro__title">The solar system is now a cookie</h2>
        <div class="intro__art"><CookieSystem :size="230" labels /></div>
        <p>
          Everything out to Neptune now fits on a <strong>{{ cookie }}</strong> cookie. The orbits on it are to scale.
        </p>
        <p>
          The Sun is a speck {{ sunUm }} micrometers across, thinner than a human hair (about {{ HAIR_UM }} micrometers).
          Earth's whole orbit is {{ earthOrbit }} across.
        </p>
      </template>

      <template v-else-if="step === 2">
        <p class="intro__kicker">Galaxy mode · step 3 of 4</p>
        <h2 id="intro-title" class="intro__title">Light crawls across it</h2>
        <div class="intro__art"><CookieSystem :size="230" light /></div>
        <p>
          At this scale light moves just {{ lightUmS }} micrometers a second. Sunlight still takes
          <strong>{{ lightToEdge }}</strong> to get from the Sun in the middle of the cookie to Neptune at its edge, just as it
          does in space.
        </p>
        <p>
          The nearest star, Proxima Centauri, is {{ proxima }} away: about {{ cookiesToProxima }} cookies in a row. Its light takes
          {{ PROXIMA.distanceLy.toFixed(1) }} years to reach us.
        </p>
      </template>

      <template v-else>
        <p class="intro__kicker">Galaxy mode · step 4 of 4</p>
        <h2 id="intro-title" class="intro__title">Just for fun: how big is the Milky Way at this scale?</h2>
        <p>With the solar system shrunk to a cookie, the galaxy around it is about as big as…</p>
        <div class="intro__guesses" role="radiogroup" aria-label="Your guess">
          <button
            v-for="g in GUESSES"
            :key="g.id"
            class="btn intro__guess"
            :class="{ 'is-picked': guess === g.id, 'is-answer': guess && g.id === 'continent' }"
            role="radio"
            :aria-checked="guess === g.id"
            @click="guess = g.id"
          >
            {{ g.label }}
          </button>
        </div>
        <p v-if="guess" class="intro__reveal" aria-live="polite">
          <strong>{{ verdict }}</strong> It's about {{ galaxy }} across: {{ timesUS }} the width of the United States, so
          big it has to bend over the curve of the Earth.
        </p>
      </template>

      <div class="intro__footer">
        <div class="intro__dots" aria-hidden="true">
          <span v-for="i in LAST + 1" :key="i" :class="{ 'is-on': i - 1 === step }"></span>
        </div>
        <button v-if="step > 0" class="btn" @click="step--">Back</button>
        <button class="btn btn--primary" @click="next">{{ step < LAST ? 'Next' : 'Show me the Milky Way' }}</button>
      </div>
    </div>
  </div>
</template>
