<script setup lang="ts">
import { computed } from 'vue'
import { SPEEDS, goLive, state } from '../state'

const YEAR_MS = 365.25 * 86_400_000
const RANGE_YEARS = 100

const dateLabel = computed(() => {
  const d = new Date(state.simTime)
  const date = d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  if (state.live || state.speed <= 3600) return `${date}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
  return date
})

const offsetYears = computed({
  get: () => (state.simTime - Date.now()) / YEAR_MS,
  set: (y: number) => {
    state.live = false
    state.simTime = Date.now() + y * YEAR_MS
  },
})

function setSpeed(v: number) {
  if (v === 1) {
    goLive()
    return
  }
  state.live = false
  state.playing = true
  state.speed = v
}

function togglePlay() {
  if (state.live) {
    state.live = false
    state.playing = false
    return
  }
  state.playing = !state.playing
}
</script>

<template>
  <div class="timebar">
    <button class="timebar__play" :title="state.playing ? 'Pause' : 'Play'" @click="togglePlay">
      <svg v-if="state.playing" viewBox="0 0 24 24" width="16" height="16"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>
      <svg v-else viewBox="0 0 24 24" width="16" height="16"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
    </button>
    <div class="timebar__date">
      <span>{{ dateLabel }}</span>
      <span v-if="state.live" class="timebar__live">● Live</span>
      <button v-else class="timebar__now" @click="goLive">Back to now</button>
    </div>
    <div class="timebar__speeds" role="group" aria-label="Speed">
      <button
        v-for="s in SPEEDS"
        :key="s.value"
        :class="{ 'is-active': s.value === 1 ? state.live : !state.live && state.speed === s.value }"
        @click="setSpeed(s.value)"
      >
        {{ s.label }}
      </button>
    </div>
    <label class="timebar__scrub">
      <span class="sr-only">Years from today</span>
      <input v-model.number="offsetYears" type="range" :min="-RANGE_YEARS" :max="RANGE_YEARS" step="0.01" />
      <span class="timebar__ends"><span>−100 years</span><span>today</span><span>+100 years</span></span>
    </label>
  </div>
</template>
