<script setup lang="ts">
// A short, skippable guide to the map's mouse and keyboard controls, for visitors with a mouse
// or trackpad. It floats beside the map rather than covering it, so each control can be tried
// while reading. These are MapLibre's default handlers plus the site's right-click menu.
import { onBeforeUnmount, onMounted, ref } from 'vue'

const emit = defineEmits<{ done: [] }>()

interface Row {
  mouse?: 'left' | 'right' | 'wheel'
  keys: string[]
  /** The keys are alternatives, not pressed together. */
  or?: boolean
  what: string
}

const STEPS: { title: string; note?: string; rows: Row[] }[] = [
  {
    title: 'Getting around',
    rows: [
      { mouse: 'left', keys: ['Left-drag'], what: 'Move around' },
      { mouse: 'right', keys: ['Right-drag'], what: 'Rotate side to side, tilt up and down' },
      { mouse: 'wheel', keys: ['Scroll'], what: 'Zoom in and out (pinch on a trackpad)' },
    ],
  },
  {
    title: 'A few more moves',
    rows: [
      { mouse: 'right', keys: ['Right-click'], what: 'Put the Sun there' },
      { keys: ['Click a name'], what: 'Open its card' },
      { keys: ['Ctrl', 'Drag'], what: 'Rotate and tilt, without a right button' },
      { keys: ['Shift', 'Scroll'], what: 'Zoom slowly, for the tiny planets' },
      { keys: ['Shift', 'Drag'], what: 'Zoom into a box you draw' },
      { keys: ['Double-click'], what: 'Zoom in (hold Shift to zoom out)' },
    ],
  },
  {
    title: 'With the keyboard',
    note: 'Click the map first.',
    rows: [
      { keys: ['←', '↑', '→', '↓'], or: true, what: 'Move around' },
      { keys: ['Shift', 'Arrows'], what: 'Rotate and tilt' },
      { keys: ['+', '−'], or: true, what: 'Zoom in and out' },
    ],
  },
]
const LAST = STEPS.length - 1

const step = ref(0)
function next() {
  if (step.value < LAST) step.value++
  else emit('done')
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('done')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <section class="guide" role="dialog" aria-labelledby="guide-title">
    <button class="intro__skip" @click="emit('done')">Skip</button>
    <p class="intro__kicker">Map controls · {{ step + 1 }} of {{ STEPS.length }}</p>
    <h2 id="guide-title" class="guide__title">{{ STEPS[step].title }}</h2>
    <p v-if="STEPS[step].note" class="guide__note">{{ STEPS[step].note }}</p>

    <ul class="guide__rows">
      <li v-for="(r, i) in STEPS[step].rows" :key="step + '-' + i" class="guide__row">
        <span class="guide__icon">
          <svg v-if="r.mouse" class="guide__mouse" viewBox="0 0 24 34" width="20" height="28" aria-hidden="true">
            <rect x="2.5" y="2.5" width="19" height="29" rx="9.5" fill="none" stroke="currentColor" stroke-width="1.5" />
            <path d="M12 2.5 A9.5 9.5 0 0 0 2.5 12 V14 H12 Z" :class="{ 'is-on': r.mouse === 'left' }" stroke="currentColor" />
            <path d="M12 2.5 A9.5 9.5 0 0 1 21.5 12 V14 H12 Z" :class="{ 'is-on': r.mouse === 'right' }" stroke="currentColor" />
            <rect
              class="guide__wheel"
              :class="{ 'is-on': r.mouse === 'wheel' }"
              x="10.2"
              y="5.5"
              width="3.6"
              height="7"
              rx="1.8"
              stroke="currentColor"
            />
          </svg>
        </span>
        <span class="guide__label">
          <template v-for="(k, j) in r.keys" :key="k">
            <span v-if="j > 0 && !r.or" class="guide__plus">+</span><kbd>{{ k }}</kbd>
          </template>
        </span>
        <span class="guide__what">{{ r.what }}</span>
      </li>
    </ul>

    <div class="intro__footer">
      <div class="intro__dots" aria-hidden="true">
        <span v-for="i in STEPS.length" :key="i" :class="{ 'is-on': i - 1 === step }"></span>
      </div>
      <button v-if="step > 0" class="btn" @click="step--">Back</button>
      <button class="btn btn--primary" @click="next">{{ step < LAST ? 'Next' : 'Got it' }}</button>
    </div>
  </section>
</template>
