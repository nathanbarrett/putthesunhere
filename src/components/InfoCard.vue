<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { BELTS, BODY_BY_ID, MILKY_WAY, PROXIMA, type BodyId } from '../data/bodies'
import { formatDuration, formatModelLength, formatModelSpeed, formatRealKm, formatWalk } from '../lib/format'
import { planeToLngLat, type LngLat } from '../lib/geo'
import {
  EARTH_CIRCUMFERENCE_KM,
  LIGHT_YEAR_KM,
  MODEL_LIGHT_M_S,
  kmToModelMeters,
  lightSeconds,
  walkSeconds,
} from '../lib/scale'
import { placeNear } from '../services/photon'
import { state } from '../state'
import CompareArt from './CompareArt.vue'
import ExtraCard from './ExtraCard.vue'
import { EXTRA_BY_ID, REGION_BY_ID } from '../data/extras'

const emit = defineEmits<{ fly: [id: BodyId]; flyExtra: [id: string]; lap: []; galaxy: [] }>()

const sel = computed(() => state.selected)
const body = computed(() => (sel.value && sel.value in BODY_BY_ID ? BODY_BY_ID[sel.value as BodyId] : null))
const belt = computed(() => BELTS.find((b) => b.id === sel.value) ?? null)
const isExtra = computed(() => !!sel.value && (sel.value in EXTRA_BY_ID || sel.value in REGION_BY_ID))

/** Where the selected body sits on the map right now (its true position, not the enlarged one). */
const where = computed<LngLat | null>(() => {
  const b = body.value
  const p = state.positions
  if (!b || !p) return null
  if (b.id === 'sun') return state.sun
  return planeToLngLat(state.sun, p[b.id], state.rotation)
})

const distanceKm = computed(() => (body.value && state.positions ? state.positions.distanceKm[body.value.id] : 0))
const modelDistance = computed(() => kmToModelMeters(distanceKm.value))
const moonDistanceKm = computed(() => state.positions?.moonDistanceKm ?? BODY_BY_ID.moon.meanDistanceKm)
const moonDistanceHere = computed(() => formatModelLength(kmToModelMeters(moonDistanceKm.value)))
const speed = computed(() => (body.value ? formatModelSpeed(kmToModelMeters(body.value.orbitalSpeedKmS)) : null))

const near = ref<string | null>(null)
let lookedUp: LngLat | null = null
watch(
  where,
  async (w) => {
    if (!w) {
      near.value = null
      lookedUp = null
      return
    }
    // Look the place up again only once the body has moved more than ~20 m.
    if (lookedUp && Math.abs(lookedUp.lat - w.lat) < 2e-4 && Math.abs(lookedUp.lng - w.lng) < 2e-4) return
    lookedUp = w
    const at = w
    const name = await placeNear(at)
    if (lookedUp === at) near.value = name
  },
  { immediate: true },
)
watch(sel, () => {
  near.value = null
  lookedUp = null
})

const proximaKm = kmToModelMeters(PROXIMA.distanceLy * LIGHT_YEAR_KM) / 1000
const milkyWayKm = kmToModelMeters(MILKY_WAY.diameterLy * LIGHT_YEAR_KM) / 1000
const centerKm = kmToModelMeters(MILKY_WAY.sunFromCenterLy * LIGHT_YEAR_KM) / 1000

function close() {
  state.selected = null
}
</script>

<template>
  <aside v-if="sel" class="card" aria-live="polite">
    <button class="card__close" aria-label="Close" @click="close">×</button>

    <!-- A body: the Sun, a planet, the Moon or Pluto -->
    <template v-if="body">
      <p class="card__kicker">{{ body.kind }}</p>
      <h2 class="card__title">{{ body.name }}</h2>
      <div :class="{ 'compare-stack': body.id === 'earth' }">
        <CompareArt :body="body" />
        <CompareArt v-if="body.id === 'earth'" :body="BODY_BY_ID.moon" :relative-to="body" />
      </div>
      <ul v-if="body.id === 'earth'" class="card__list card__moon-distance">
        <li>
          The Moon is {{ formatRealKm(moonDistanceKm) }} from Earth.
          At this scale, the marble and rice are <strong>{{ moonDistanceHere }}</strong> apart.
        </li>
      </ul>
      <p v-else class="card__lead">
        Here it is <strong>{{ formatModelLength(kmToModelMeters(body.diameterKm)) }}</strong> across, about
        <template v-if="body.compare.phrase"><strong>{{ body.compare.phrase }}</strong>.</template>
        <template v-else>the size of <strong>{{ body.compare.label }}</strong>.</template>
      </p>
      <dl class="card__facts">
        <div>
          <dt>Real size</dt>
          <dd>{{ formatRealKm(body.diameterKm) }} across</dd>
        </div>
        <template v-if="body.id === 'sun'">
          <div>
            <dt>Light here</dt>
            <dd>
              crawls at {{ formatModelLength(MODEL_LIGHT_M_S) }} a second, slower than a stroll. It takes
              {{ formatDuration(lightSeconds(BODY_BY_ID.earth.meanDistanceKm)) }} to reach the Earth marble 150 m away.
            </dd>
          </div>
          <div>
            <dt>Spins</dt>
            <dd>once about every 25 days at its equator</dd>
          </div>
        </template>
        <template v-else>
          <div v-if="body.id === 'moon'">
            <dt>From Earth</dt>
            <dd>
              {{ formatRealKm(moonDistanceKm) }} → <strong>{{ moonDistanceHere }}</strong> here
            </dd>
          </div>
          <div>
            <dt>From the Sun today</dt>
            <dd>
              {{ formatRealKm(distanceKm) }} → <strong>{{ formatModelLength(modelDistance) }}</strong> here,
              {{ formatWalk(walkSeconds(modelDistance)) }}
            </dd>
          </div>
          <div>
            <dt>Sunlight</dt>
            <dd>
              takes {{ formatDuration(lightSeconds(distanceKm)) }} to get here, crawling at
              {{ formatModelLength(MODEL_LIGHT_M_S) }} a second in this model
            </dd>
          </div>
          <div v-if="speed">
            <dt>Moving</dt>
            <dd>{{ speed.perMinute }} ({{ speed.perDay }}) {{ body.id === 'moon' ? 'around Earth' : 'along its orbit' }}</dd>
          </div>
        </template>
        <div v-if="near">
          <dt>{{ body.id === 'sun' ? 'Sitting at' : 'Lands near' }}</dt>
          <dd>{{ near }}</dd>
        </div>
      </dl>
      <ul class="card__list">
        <li v-for="f in body.facts" :key="f">{{ f }}</li>
      </ul>
      <div class="card__actions">
        <button class="btn btn--primary" @click="emit('fly', body.id)">Fly here</button>
      </div>
    </template>

    <!-- A belt -->
    <template v-else-if="belt">
      <p class="card__kicker">Region</p>
      <h2 class="card__title">{{ belt.name }}</h2>
      <p class="card__lead">
        A ring from <strong>{{ formatModelLength(kmToModelMeters(belt.innerKm)) }}</strong> to
        <strong>{{ formatModelLength(kmToModelMeters(belt.outerKm)) }}</strong> from the Sun here.
      </p>
      <ul class="card__list">
        <li v-for="f in belt.facts" :key="f">{{ f }}</li>
      </ul>
    </template>

    <!-- Beyond the map -->
    <template v-else-if="sel === 'proxima'">
      <p class="card__kicker">Beyond the map · the nearest star</p>
      <h2 class="card__title">{{ PROXIMA.name }}</h2>
      <p class="card__lead">
        At this scale it is <strong>{{ Math.round(proximaKm).toLocaleString() }} km</strong> away: one full lap around the
        Earth, plus about {{ Math.round(proximaKm - EARTH_CIRCUMFERENCE_KM) }} km.
      </p>
      <dl class="card__facts">
        <div>
          <dt>Real distance</dt>
          <dd>{{ formatRealKm(PROXIMA.distanceLy * LIGHT_YEAR_KM) }} ({{ PROXIMA.distanceLy }} light-years)</dd>
        </div>
      </dl>
      <ul class="card__list">
        <li v-for="f in PROXIMA.facts" :key="f">{{ f }}</li>
      </ul>
      <div class="card__actions">
        <button class="btn btn--primary" @click="emit('lap')">Show me the lap</button>
        <button class="btn" @click="state.selected = 'milky-way'">And the Milky Way?</button>
      </div>
    </template>

    <template v-else-if="sel === 'milky-way'">
      <p class="card__kicker">Beyond the map · our galaxy</p>
      <h2 class="card__title">{{ MILKY_WAY.name }}</h2>
      <p class="card__lead">
        At this scale it would be about <strong>{{ formatRealKm(milkyWayKm) }}</strong> across. It could never fit on Earth:
        it would stretch past the real orbit of Jupiter. At a second scale, 1 to 100 trillion, it does fit: bent over the
        globe.
      </p>
      <dl class="card__facts">
        <div>
          <dt>Its center</dt>
          <dd>would be {{ formatRealKm(centerKm) }} from your Sun here: farther than the real Mars is from the real Sun</dd>
        </div>
        <div>
          <dt>Real size</dt>
          <dd>about {{ MILKY_WAY.diameterLy.toLocaleString() }} light-years across</dd>
        </div>
      </dl>
      <ul class="card__list">
        <li v-for="f in MILKY_WAY.facts" :key="f">{{ f }}</li>
      </ul>
      <div class="card__actions">
        <button class="btn btn--primary" @click="emit('galaxy')">Shrink it onto the Earth</button>
        <button class="btn" @click="state.selected = 'proxima'">The nearest star</button>
      </div>
    </template>

    <!-- An added object or region -->
    <ExtraCard v-else-if="isExtra" @fly="(id) => emit('flyExtra', id)" />
  </aside>
</template>
