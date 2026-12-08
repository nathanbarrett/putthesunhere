<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { BODIES, type BodyId } from './data/bodies'
import { buildQuery, readUrl } from './lib/url'
import { SolarMap } from './map/SolarMap'
import { setRotation, setShown, state } from './state'
import InfoCard from './components/InfoCard.vue'
import SearchBox from './components/SearchBox.vue'
import TimeBar from './components/TimeBar.vue'
import RotationControl from './components/RotationControl.vue'
import ExtrasPanel from './components/ExtrasPanel.vue'
import GalaxyCard from './components/GalaxyCard.vue'
import GalaxyIntro from './components/GalaxyIntro.vue'
import ControlsGuide from './components/ControlsGuide.vue'
import { LANDMARKS } from './data/galaxy'
import { formatModelLength } from './lib/format'
import { lyToGalaxyMeters } from './lib/scale'

const mapEl = ref<HTMLElement>()
const solar = shallowRef<SolarMap>()
const lapDone = ref(false)
const showHint = ref(true)

// Read the share link before the map starts, so it opens where the link says.
const fromUrl = readUrl(location.search)
if (fromUrl.sun) {
  state.sun = fromUrl.sun
  showHint.value = false
}
if (fromUrl.rotation) setRotation(fromUrl.rotation)
if (fromUrl.shown.length) setShown(fromUrl.shown, true)
if (fromUrl.galaxy) state.view = 'galaxy'
// Open on the Sun's card. A galaxy link opens on the Milky Way's instead (enterGalaxy).
else state.selected = 'sun'

/**
 * The walk-through explaining galaxy mode's smaller scale. Shown before entering it, and over
 * it when a shared link opens straight into galaxy mode.
 */
const intro = ref<'enter' | 'explain' | null>(fromUrl.galaxy ? 'explain' : null)
function introDone() {
  if (intro.value === 'enter') solar.value?.enterGalaxy()
  intro.value = null
}
if (fromUrl.time !== null) {
  state.simTime = fromUrl.time
  state.live = false
  state.playing = false
}

const noWebGL = ref(false)

/** Read or set a "seen it" flag in localStorage; with storage off, treat it as unseen. */
function seen(key: string) {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
function markSeen(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    /* storage is off: it may show again next visit */
  }
}

/**
 * First visit: invite the visitor to put the Sun somewhere they know, which is what makes the
 * distances mean something. Not shown for shared links, which already say where the Sun is.
 * Moving the Sun any way at all, or "Not now", ends it for good.
 */
const PLACE_SEEN_KEY = 'putthesunhere:place-seen'
const search = ref<InstanceType<typeof SearchBox>>()
const placeInvite = ref(!fromUrl.sun && !fromUrl.galaxy && !seen(PLACE_SEEN_KEY))
function placeDone() {
  placeInvite.value = false
  showHint.value = false
  markSeen(PLACE_SEEN_KEY)
}
watch(
  () => state.sunMoves,
  () => placeInvite.value && placeDone(),
)

/**
 * The map controls guide. Shown once to visitors with a mouse or trackpad (remembered in
 * localStorage); the mouse button in the header brings it back.
 */
const GUIDE_SEEN_KEY = 'putthesunhere:controls-seen'
const hasMouse = matchMedia('(hover: hover) and (pointer: fine)').matches
const showGuide = ref(false)
function guideDone() {
  showGuide.value = false
  markSeen(GUIDE_SEEN_KEY)
}

onMounted(() => {
  try {
    solar.value = new SolarMap(mapEl.value!)
  } catch (e) {
    console.error(e)
    noWebGL.value = true
    return
  }
  if (import.meta.env.DEV) (window as unknown as { solar: SolarMap }).solar = solar.value
  solar.value.map.once('movestart', () => (showHint.value = false))
  if (hasMouse && !seen(GUIDE_SEEN_KEY)) showGuide.value = true
})
onBeforeUnmount(() => solar.value?.destroy())

// Keep the address bar's share link current, at most once a second.
let urlTimer: number | undefined
watch(
  () => [
    state.sun.lat,
    state.sun.lng,
    state.rotation,
    state.shown.join(),
    state.view,
    state.live,
    state.live ? 0 : Math.round(state.simTime / 60_000),
  ],
  () => {
    window.clearTimeout(urlTimer)
    urlTimer = window.setTimeout(() => {
      history.replaceState(null, '', buildQuery(state.sun, state.live ? null : state.simTime, state.rotation, state.shown, state.view === 'galaxy'))
    }, 1000)
  },
)

function select(id: BodyId) {
  state.selected = id
  solar.value?.flyToBody(id)
}

function startLap() {
  lapDone.value = false
  solar.value?.startLap(() => (lapDone.value = true))
}

/** Galaxy mode's landmarks for the bottom rail: your Sun, then outward. */
const galaxyRail = [
  { id: 'sun', name: 'Your Sun', color: '#ffd27a' },
  ...LANDMARKS.filter((l) => !l.offEarth).map((l) => ({ id: l.id, name: l.name.replace(/^The /, ''), color: l.color })),
]
const lightYearHere = formatModelLength(lyToGalaxyMeters(1))

function flyLandmark(id: string) {
  state.selected = id
  solar.value?.flyToLandmark(id)
}

const copied = ref(false)
async function share() {
  const url =
    location.origin + buildQuery(state.sun, state.live ? null : state.simTime, state.rotation, state.shown, state.view === 'galaxy')
  try {
    if (navigator.share) await navigator.share({ title: 'Put the Sun Here', url })
    else {
      await navigator.clipboard.writeText(url)
      copied.value = true
      setTimeout(() => (copied.value = false), 2000)
    }
  } catch {
    /* the user closed the share sheet */
  }
}
</script>

<template>
  <div ref="mapEl" class="map"></div>
  <div v-if="noWebGL" class="no-webgl">
    <h2>This map needs WebGL2</h2>
    <p>Your browser can't draw 3D graphics here. Try a recent Chrome, Firefox, Safari or Edge, with hardware acceleration on.</p>
  </div>

  <header class="top">
    <div class="brand">
      <div class="brand__row">
        <h1>Put the Sun Here</h1>
        <button
          v-if="hasMouse"
          class="brand__icon"
          title="Map controls"
          aria-label="Map controls"
          @click="showGuide = !showGuide"
        >
          <svg viewBox="0 0 24 34" width="13" height="18" aria-hidden="true">
            <rect x="2.5" y="2.5" width="19" height="29" rx="9.5" fill="none" stroke="currentColor" stroke-width="2.2" />
            <path d="M12 2.5 V13 M2.5 13 H21.5" stroke="currentColor" stroke-width="2" />
          </svg>
        </button>
        <a
          class="brand__icon"
          href="https://github.com/nathanbarrett/putthesunhere"
          target="_blank"
          rel="noopener"
          title="Source code on GitHub"
          aria-label="Source code on GitHub"
        >
          <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
            <path
              fill="currentColor"
              d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
            />
          </svg>
        </a>
      </div>
      <p v-if="state.view === 'galaxy'">The Milky Way at 1 : 100,000,000,000,000 · a light-year is {{ lightYearHere }} here</p>
      <p v-else>The solar system at 1 : 1,000,000,000 · 1 m here is a million km in space</p>
    </div>
    <SearchBox ref="search" :invite="placeInvite" />
    <div v-if="placeInvite" class="invite" role="note">
      <p>
        <strong>Start somewhere you know.</strong> Put the Sun on your home, your school or a park you know well. The planets
        will land on streets you recognize, and their distances will start to feel real.
      </p>
      <div class="invite__actions">
        <button class="btn btn--primary" @click="search?.useMyLocation()">Use my location</button>
        <button class="btn" @click="search?.focus()">Search a place</button>
        <button class="invite__skip" @click="placeDone">Not now</button>
      </div>
      <p class="invite__or">You can also right-click or long-press anywhere on the map.</p>
    </div>
    <p v-else-if="showHint" class="hint">Put the Sun anywhere: search above, or right-click / long-press the map.</p>
  </header>

  <nav v-if="state.view === 'solar'" class="views">
    <button class="btn" @click="solar?.flyHome()">☀ Back to the Sun</button>
    <button class="btn" @click="solar?.flyOverview()">See it all</button>
    <ExtrasPanel @fly="(id) => solar?.flyToExtra(id)" />
    <button class="btn" @click="state.selected = 'proxima'">Beyond the map</button>
    <button class="btn" @click="intro = 'enter'">✦ Milky Way</button>
    <button class="btn" @click="share">{{ copied ? 'Link copied' : 'Share' }}</button>
  </nav>
  <nav v-else-if="state.view === 'galaxy'" class="views">
    <button class="btn" @click="solar?.exitGalaxy()">☀ Back to the solar system</button>
    <button class="btn" @click="(state.selected = 'milky-way'), solar?.flyGalaxyOverview()">See the whole galaxy</button>
    <button class="btn" @click="intro = 'explain'">Why so small?</button>
    <button class="btn" @click="share">{{ copied ? 'Link copied' : 'Share' }}</button>
  </nav>

  <div v-if="state.view === 'lap'" class="lap-panel">
    <p v-if="!lapDone">Walking to the nearest star, at 1 to 1 billion…</p>
    <template v-else>
      <p>
        <strong>One lap around the whole Earth, and a little more.</strong> That's how far the nearest star would be from your
        1.39 m Sun.
      </p>
    </template>
    <button class="btn btn--primary" @click="solar?.endLap()">Back to the solar system</button>
  </div>

  <InfoCard
    v-if="state.view === 'solar'"
    @fly="(id) => solar?.flyToBody(id)"
    @fly-extra="(id) => solar?.flyToExtra(id)"
    @lap="startLap"
    @galaxy="intro = 'enter'"
  />
  <GalaxyCard v-if="state.view === 'galaxy'" @fly="(id) => solar?.flyToLandmark(id)" />
  <GalaxyIntro v-if="intro" @done="introDone" />
  <ControlsGuide
    v-if="showGuide && !intro && !placeInvite && !noWebGL"
    :class="{ 'guide--beside-card': state.selected && state.view !== 'lap' }"
    @done="guideDone"
  />

  <footer v-if="state.view === 'solar'" class="bottom">
    <div class="rail" role="toolbar" aria-label="Bodies">
      <button
        v-for="b in BODIES"
        :key="b.id"
        class="rail__chip"
        :class="{ 'is-active': state.selected === b.id }"
        @click="select(b.id)"
      >
        <span class="rail__dot" :style="{ background: b.color }"></span>{{ b.name.replace(/^The /, '') }}
      </button>
    </div>
    <div class="bottom__row">
      <TimeBar />
      <RotationControl />
      <label class="size-toggle" :title="'Show every body at its real size at this scale'">
        <input v-model="state.trueSize" type="checkbox" />
        <span>{{ state.trueSize ? 'True size: the planets are specks' : 'Planets enlarged so you can find them' }}</span>
      </label>
    </div>
  </footer>
  <footer v-else-if="state.view === 'galaxy'" class="bottom">
    <div class="rail" role="toolbar" aria-label="Landmarks">
      <button
        v-for="l in galaxyRail"
        :key="l.id"
        class="rail__chip"
        :class="{ 'is-active': state.selected === l.id }"
        @click="flyLandmark(l.id)"
      >
        <span class="rail__dot" :style="{ background: l.color }"></span>{{ l.name }}
      </button>
    </div>
  </footer>
</template>
