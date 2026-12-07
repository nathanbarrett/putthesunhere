<script setup lang="ts">
// Turn the whole solar system around the Sun. Coarse: drag Earth around the dial. Fine: hold
// Shift while dragging (10× slower), use the ±0.1° buttons (they repeat while held), arrow keys
// on the dial (Shift for 0.1°), or type an exact angle.
import { computed, onBeforeUnmount, ref } from 'vue'
import { bearingOf, rotatePlane } from '../lib/geo'
import { setRotation, state } from '../state'

const open = ref(false)
const dial = ref<SVGSVGElement>()
const SIZE = 148
const C = SIZE / 2
const R = 56

const earthBase = computed(() => state.positions?.earth ?? { x: 0, y: 1 })
/** Earth's compass bearing from the Sun on the map right now. */
const earthBearing = computed(() => bearingOf(rotatePlane(earthBase.value, state.rotation)))
const earthDot = computed(() => {
  const a = (earthBearing.value * Math.PI) / 180
  return { x: C + R * Math.sin(a), y: C - R * Math.cos(a) }
})
/** Where the March-equinox direction (♈) points now: east, turned by the rotation. */
const equinox = computed(() => {
  const a = ((90 + state.rotation) * Math.PI) / 180
  return { x: C + (R + 14) * Math.sin(a), y: C - (R + 14) * Math.cos(a) }
})

const display = computed({
  get: () => state.rotation.toFixed(1),
  set: (v: string) => {
    const n = Number(v)
    if (Number.isFinite(n)) setRotation(n)
  },
})

function nudge(d: number) {
  setRotation(state.rotation + d)
}

// Hold a nudge button to keep turning.
let holdTimer: number | undefined
let holdInterval: number | undefined
function startHold(d: number) {
  nudge(d)
  holdTimer = window.setTimeout(() => {
    holdInterval = window.setInterval(() => nudge(d), 60)
  }, 350)
}
function stopHold() {
  window.clearTimeout(holdTimer)
  window.clearInterval(holdInterval)
}

// Dragging on the dial.
let dragging = false
let lastPointer = 0
function pointerBearing(e: PointerEvent) {
  const r = dial.value!.getBoundingClientRect()
  const dx = e.clientX - (r.left + r.width / 2)
  const dy = e.clientY - (r.top + r.height / 2)
  return (Math.atan2(dx, -dy) * 180) / Math.PI
}
function onDown(e: PointerEvent) {
  dragging = true
  dial.value!.setPointerCapture(e.pointerId)
  lastPointer = pointerBearing(e)
  if (!e.shiftKey) setRotation(state.rotation + (lastPointer - earthBearing.value))
}
function onMove(e: PointerEvent) {
  if (!dragging) return
  const b = pointerBearing(e)
  let d = b - lastPointer
  if (d > 180) d -= 360
  if (d < -180) d += 360
  lastPointer = b
  nudge(e.shiftKey ? d / 10 : d)
}
function onUp() {
  dragging = false
}
function onKey(e: KeyboardEvent) {
  const step = e.shiftKey ? 0.1 : 1
  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nudge(step)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nudge(-step)
  else if (e.key === 'PageUp') nudge(10)
  else if (e.key === 'PageDown') nudge(-10)
  else return
  e.preventDefault()
}

const ticks = Array.from({ length: 72 }, (_, i) => i * 5)
onBeforeUnmount(stopHold)
</script>

<template>
  <div class="rotate">
    <button class="rotate__toggle" :class="{ 'is-open': open }" :aria-expanded="open" @click="open = !open">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        <path d="M20 4v4.5h-4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <span>Rotate {{ state.rotation.toFixed(1) }}°</span>
    </button>

    <div v-if="open" class="rotate__panel" role="dialog" aria-label="Rotate the solar system">
      <svg
        ref="dial"
        class="rotate__dial"
        :viewBox="`0 0 ${SIZE} ${SIZE}`"
        :width="SIZE"
        :height="SIZE"
        tabindex="0"
        role="slider"
        aria-label="Rotation"
        aria-valuemin="0"
        aria-valuemax="360"
        :aria-valuenow="state.rotation"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @keydown="onKey"
      >
        <circle :cx="C" :cy="C" :r="R + 22" class="rotate__face" />
        <line
          v-for="t in ticks"
          :key="t"
          :x1="C + (R + 18) * Math.sin((t * Math.PI) / 180)"
          :y1="C - (R + 18) * Math.cos((t * Math.PI) / 180)"
          :x2="C + (R + (t % 45 === 0 ? 12 : 15)) * Math.sin((t * Math.PI) / 180)"
          :y2="C - (R + (t % 45 === 0 ? 12 : 15)) * Math.cos((t * Math.PI) / 180)"
          class="rotate__tick"
          :class="{ 'is-major': t % 45 === 0 }"
        />
        <text :x="C" :y="12" class="rotate__north">N</text>
        <circle :cx="C" :cy="C" :r="R" class="rotate__orbit" />
        <circle :cx="C" :cy="C" :r="R * 0.55" class="rotate__orbit rotate__orbit--inner" />
        <line :x1="C" :y1="C" :x2="earthDot.x" :y2="earthDot.y" class="rotate__ray" />
        <circle :cx="C" :cy="C" r="9" class="rotate__sun" />
        <circle :cx="earthDot.x" :cy="earthDot.y" r="8" class="rotate__earth" />
        <text :x="equinox.x" :y="equinox.y + 4" class="rotate__equinox">♈</text>
      </svg>

      <div class="rotate__side">
        <label class="rotate__field">
          <span>Turned</span>
          <input v-model.lazy="display" type="number" min="0" max="360" step="0.1" inputmode="decimal" />
          <span>° clockwise</span>
        </label>
        <p class="rotate__readout">Earth is due {{ earthBearing.toFixed(1) }}° from the Sun.</p>
        <div class="rotate__nudges">
          <button
            v-for="d in [-10, -1, -0.1, 0.1, 1, 10]"
            :key="d"
            @pointerdown.prevent="startHold(d)"
            @pointerup="stopHold"
            @pointerleave="stopHold"
            @keydown.enter.prevent="nudge(d)"
          >
            {{ d > 0 ? '+' : '−' }}{{ Math.abs(d) }}°
          </button>
        </div>
        <button class="rotate__reset" :disabled="state.rotation === 0" @click="setRotation(0)">Reset to true orientation</button>
        <p class="rotate__tip">
          Drag Earth around the dial. Hold <kbd>Shift</kbd> for fine control. Or right-click the map → “Point Earth here”.
        </p>
      </div>
    </div>
  </div>
</template>
