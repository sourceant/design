<script setup>
import { computed, useId } from "vue";
import { sequenceOf } from "./model";

const props = defineProps({
  ir: { type: Object, required: true },
  run: { type: Object, required: true },
  active: { type: String, default: "" },
});

const arrow = `spec-arrow-${useId()}`;
const ROW = 40;
const TOP = 52;
const CHAR = 6.2;

const sequence = computed(() => sequenceOf(props.ir, props.run));
const MAX_LANE = 300;
const LOOP = 220;
const full = (row) => `${row.label}${row.answer ? ` → ${row.answer}` : ""}`;
const span = (row) => Math.max(1, Math.abs(row.to - row.from));
const messages = computed(() =>
  sequence.value.rows.filter((row) => row.type === "message"),
);
const LANE = computed(() =>
  Math.min(
    MAX_LANE,
    Math.max(
      180,
      ...messages.value
        .filter((row) => row.from !== row.to)
        .map((row) => (full(row).length * CHAR + 40) / span(row)),
    ),
  ),
);
const room = (row) =>
  row.from === row.to ? LOOP - 40 : span(row) * LANE.value - 24;
const text = (row) => {
  const most = Math.floor(room(row) / CHAR);
  const value = full(row);
  return value.length > most ? `${value.slice(0, most - 1)}…` : value;
};
const tail = computed(() =>
  messages.value.some((row) => row.from === row.to)
    ? Math.max(0, LOOP - LANE.value / 2)
    : 0,
);
const width = computed(
  () => Math.max(1, sequence.value.actors.length) * LANE.value + tail.value,
);
const height = computed(() => TOP + sequence.value.rows.length * ROW + 16);
const x = (lane) => lane * LANE.value + LANE.value / 2;
const y = (position) => TOP + position * ROW;
</script>

<template>
  <svg
    :viewBox="`0 0 ${width} ${height}`"
    role="img"
    :aria-label="`Sequence for ${run.scenario}`"
    class="h-auto w-full text-foreground"
    :style="{ maxWidth: `${width}px` }"
  >
    <defs>
      <marker
        :id="arrow"
        viewBox="0 0 10 10"
        refX="9"
        refY="5"
        markerWidth="7"
        markerHeight="7"
        orient="auto-start-reverse"
      >
        <path d="M0,0 L10,5 L0,10 z" class="fill-muted-foreground" />
      </marker>
    </defs>
    <g v-for="(actor, lane) in sequence.actors" :key="actor.id">
      <rect
        :x="x(lane) - 74"
        y="6"
        width="148"
        height="30"
        rx="8"
        class="fill-background stroke-border"
      />
      <text
        :x="x(lane)"
        y="25"
        text-anchor="middle"
        class="fill-current text-xs font-medium"
      >
        {{ actor.name }}
      </text>
      <line
        :x1="x(lane)"
        :x2="x(lane)"
        y1="36"
        :y2="height - 6"
        class="stroke-border"
        stroke-dasharray="4 4"
      />
    </g>
    <g v-for="(row, position) in sequence.rows" :key="row.index">
      <template v-if="row.type === 'message'">
        <rect
          v-if="row.step === active"
          x="2"
          :y="y(position) - 4"
          :width="width - 4"
          :height="ROW - 8"
          rx="6"
          class="fill-primary/10"
        />
        <path
          v-if="row.from === row.to"
          :d="`M${x(row.from)},${y(position) + 8} h28 v14 h-24`"
          fill="none"
          :class="
            row.step === active ? 'stroke-primary' : 'stroke-muted-foreground'
          "
          :stroke-width="row.step === active ? 2 : 1"
          :marker-end="`url(#${arrow})`"
        />
        <line
          v-else
          :x1="x(row.from)"
          :x2="x(row.to) + (row.to > row.from ? -4 : 4)"
          :y1="y(position) + 18"
          :y2="y(position) + 18"
          :class="
            row.step === active ? 'stroke-primary' : 'stroke-muted-foreground'
          "
          :stroke-width="row.step === active ? 2 : 1"
          :marker-end="`url(#${arrow})`"
        />
        <text
          :x="
            row.from === row.to
              ? x(row.from) + 36
              : (x(row.from) + x(row.to)) / 2
          "
          :y="row.from === row.to ? y(position) + 19 : y(position) + 11"
          :text-anchor="row.from === row.to ? 'start' : 'middle'"
          class="fill-current text-[11px]"
          :class="row.step === active ? 'font-semibold' : ''"
        >
          <title>{{ full(row) }}</title>
          {{ text(row) }}
        </text>
      </template>
      <text
        v-else
        :x="width / 2"
        :y="y(position) + 20"
        text-anchor="middle"
        class="text-[11px] italic"
        :class="row.value ? 'fill-success' : 'fill-muted-foreground'"
      >
        {{ row.value ? "Yes" : "No" }}: {{ row.text }}
      </text>
    </g>
  </svg>
</template>
