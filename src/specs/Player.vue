<script setup>
import UiCard from "../components/Card.vue";
import UiButton from "../components/Button.vue";
import Empty from "../components/Empty.vue";
import Status from "../components/Status.vue";
import Tabs from "../components/Tabs.vue";
import { computed, onUnmounted, ref, watch } from "vue";
import {
  ChevronDown,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-vue-next";
import Sequence from "./Sequence.vue";
import Film from "./Film.vue";
import {
  STATUS_LABEL,
  STATUS_TONE,
  actorOf,
  lifecycle,
  playerSteps,
  scenarioTone,
  stateRows,
  verifyFor,
} from "./model";

/* Plays one scenario of the spec step by step: who talks to whom, which
 * requirement each step stands for, and what it changed. */

const props = defineProps({
  ir: { type: Object, required: true },
  narration: { type: Object, default: null },
  clip: { type: Function, default: null },
});
const scenario = defineModel("scenario", { type: String, default: "" });

const VIEWS = [
  { id: "film", label: "Film" },
  { id: "sequence", label: "Sequence" },
  { id: "state", label: "States" },
];
const TICK = {
  met: "bg-success",
  not_met: "bg-destructive",
  pending: "bg-warning",
  simulated: "bg-sky-500",
  uncovered: "bg-muted-foreground/40",
};
const DOT = {
  danger: "bg-destructive",
  success: "bg-success",
  info: "bg-sky-500",
  neutral: "bg-muted-foreground",
};

const view = ref("film");
const tick = ref(0);
const playing = ref(false);
let timer = null;

const runs = computed(() => props.ir.runs ?? []);
const run = computed(
  () =>
    runs.value.find((one) => one.scenario === scenario.value) ??
    runs.value[0] ??
    null,
);
const steps = computed(() =>
  run.value ? playerSteps(props.ir, run.value) : [],
);
const current = computed(
  () => steps.value[Math.min(tick.value, steps.value.length - 1)] ?? null,
);
const requirement = computed(
  () =>
    (props.ir.requirements ?? []).find(
      (one) => one.id === current.value?.requirement,
    ) ?? null,
);
const evidence = computed(() =>
  run.value ? verifyFor(props.ir, run.value.scenario) : null,
);
const tone = computed(() => scenarioTone(props.ir, run.value));
const title = (name) =>
  (props.ir.scenarios ?? []).find((one) => one.id === name)?.title ?? name;
const cycle = computed(() => lifecycle(props.ir));
const rows = computed(() => stateRows(current.value));
watch(
  runs,
  (value) => {
    if (!value.some((one) => one.scenario === scenario.value))
      scenario.value = value[0]?.scenario ?? "";
  },
  { immediate: true },
);
watch(scenario, () => {
  stop();
  tick.value = 0;
});

function stop() {
  playing.value = false;
  if (timer) clearInterval(timer);
  timer = null;
}

function toggle() {
  if (playing.value) return stop();
  if (tick.value >= steps.value.length - 1) tick.value = 0;
  playing.value = true;
  timer = setInterval(() => {
    if (tick.value >= steps.value.length - 1) return stop();
    tick.value += 1;
  }, 1100);
}

function move(by) {
  stop();
  tick.value = Math.max(0, Math.min(steps.value.length - 1, tick.value + by));
}

function keys(event) {
  if (event.target.closest("select, input, textarea")) return;
  if (event.key === "ArrowRight") move(1);
  else if (event.key === "ArrowLeft") move(-1);
  else if (event.key === " ") toggle();
  else return;
  event.preventDefault();
}

onUnmounted(stop);

const values = computed(() => cycle.value?.field.values ?? []);
const stateX = (value) => values.value.indexOf(value) * 150 + 75;
const stateNow = computed(() => {
  if (!cycle.value || !current.value) return null;
  return String(
    current.value.state[cycle.value.entity]?.[cycle.value.field.name] ??
      cycle.value.field.start ??
      "",
  );
});
const moves = computed(() =>
  Object.entries(cycle.value?.field.moves ?? {}).flatMap(([from, tos]) =>
    tos.map((to) => ({ from, to })),
  ),
);
const show = (value) =>
  typeof value === "string" ? value : JSON.stringify(value);
</script>

<template>
  <Film
    v-if="view === 'film'"
    v-model:scenario="scenario"
    :ir="ir"
    :narration="narration"
    :clip="clip"
  >
    <template #controls>
      <Tabs v-model="view" :tabs="VIEWS" label="Player views" size="sm" />
    </template>
  </Film>
  <UiCard
    v-else
    class="overflow-hidden"
    tabindex="0"
    aria-label="Scenario player"
    @keydown="keys"
  >
    <Empty v-if="!run" title="No scenarios" compact class="border-0">
      Scenarios walk the flows step by step. Ask the assistant to add one for a
      flow.
    </Empty>
    <template v-else>
      <div
        class="flex flex-wrap items-center gap-2 border-b bg-muted/30 px-3 py-2"
      >
        <label
          class="relative inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-lg border bg-background pl-2.5 pr-8 text-sm"
          :title="title(run.scenario)"
        >
          <span
            class="h-2 w-2 shrink-0 rounded-full"
            :class="DOT[tone]"
            aria-hidden="true"
          />
          <select
            v-model="scenario"
            aria-label="Scenario"
            class="min-w-0 cursor-pointer appearance-none truncate bg-transparent font-mono text-xs outline-none"
          >
            <option
              v-for="one in runs"
              :key="one.scenario"
              :value="one.scenario"
            >
              {{ one.scenario }}
            </option>
          </select>
          <ChevronDown
            class="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
        </label>
        <div class="flex items-center gap-0.5">
          <UiButton
            size="icon"
            variant="ghost"
            class="h-8 w-8"
            aria-label="Back"
            :disabled="tick === 0"
            @click="move(-1)"
          >
            <SkipBack class="h-4 w-4" />
          </UiButton>
          <UiButton
            size="icon"
            class="h-8 w-8"
            :aria-label="playing ? 'Pause' : 'Play'"
            @click="toggle"
          >
            <Pause v-if="playing" class="h-4 w-4" />
            <Play v-else class="h-4 w-4" />
          </UiButton>
          <UiButton
            size="icon"
            variant="ghost"
            class="h-8 w-8"
            aria-label="Forward"
            :disabled="tick >= steps.length - 1"
            @click="move(1)"
          >
            <SkipForward class="h-4 w-4" />
          </UiButton>
        </div>
        <span
          class="w-10 text-center font-mono text-xs tabular-nums text-muted-foreground"
        >
          {{ tick + 1 }}/{{ steps.length }}
        </span>
        <Status
          class="ml-auto"
          :tone="run.passed ? 'success' : 'danger'"
          :label="run.passed ? `Ends ${run.outcome ?? 'open'}` : 'Fails'"
        />
        <Tabs v-model="view" :tabs="VIEWS" label="Player views" size="sm" />
      </div>

      <div
        class="flex items-center gap-1 px-3 pt-3"
        role="list"
        aria-label="Steps"
      >
        <button
          v-for="one in steps"
          :key="one.index"
          type="button"
          role="listitem"
          :title="`${one.step}: ${STATUS_LABEL[one.status]}`"
          :aria-label="one.step"
          :aria-current="one.index === tick ? 'step' : undefined"
          class="h-2 flex-1 rounded-full transition-all"
          :class="[
            TICK[one.status],
            one.index === tick ? 'scale-y-150' : '',
            one.index <= tick ? '' : 'opacity-30',
          ]"
          @click="move(one.index - tick)"
        />
      </div>

      <div class="grid gap-4 p-3 xl:grid-cols-[minmax(0,1fr)_280px]">
        <div
          class="flex min-h-[260px] min-w-0 items-center justify-center rounded-xl bg-muted/20 p-3"
        >
          <Sequence
            v-if="view === 'sequence'"
            :ir="ir"
            :run="run"
            :active="current?.step"
          />

          <svg
            v-else-if="cycle"
            :viewBox="`0 0 ${values.length * 150} 130`"
            role="img"
            :aria-label="`${cycle.entity}.${cycle.field.name} states`"
            class="h-auto w-full text-foreground"
            :style="{ maxWidth: `${values.length * 150}px` }"
          >
            <path
              v-for="one in moves"
              :key="`${one.from}-${one.to}`"
              :d="`M${stateX(one.from)},50 C${stateX(one.from)},${values.indexOf(one.to) > values.indexOf(one.from) ? 110 : -10} ${stateX(one.to)},${values.indexOf(one.to) > values.indexOf(one.from) ? 110 : -10} ${stateX(one.to)},50`"
              fill="none"
              class="stroke-border"
            />
            <g v-for="value in values" :key="value">
              <rect
                :x="stateX(value) - 60"
                y="35"
                width="120"
                height="30"
                rx="15"
                :class="
                  value === stateNow
                    ? 'fill-primary/15 stroke-primary'
                    : 'fill-muted stroke-border'
                "
              />
              <text
                :x="stateX(value)"
                y="55"
                text-anchor="middle"
                class="fill-current font-mono text-[11px]"
              >
                {{ value }}
              </text>
            </g>
            <text x="4" y="14" class="fill-muted-foreground text-[11px]">
              {{ cycle.entity }}.{{ cycle.field.name }}
            </text>
          </svg>

          <div v-else class="w-full self-start">
            <table class="w-full text-xs">
              <caption class="sr-only">
                State after
                {{
                  current?.step
                }}
              </caption>
              <tbody class="divide-y">
                <tr
                  v-for="row in rows"
                  :key="row.path"
                  :class="row.changed ? 'bg-primary/5' : ''"
                >
                  <td
                    class="px-2.5 py-1.5 font-mono"
                    :class="
                      row.changed
                        ? 'font-semibold text-primary'
                        : 'text-muted-foreground'
                    "
                  >
                    {{ row.path }}
                  </td>
                  <td
                    class="px-2.5 py-1.5 text-right font-mono"
                    :class="row.changed ? 'font-semibold' : ''"
                  >
                    {{ show(row.value) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <aside
          v-if="current"
          aria-label="Inspector"
          class="min-w-0 space-y-3 rounded-xl border p-3 text-sm"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="truncate font-mono text-xs">{{
              current.requirement
            }}</span>
            <Status
              :tone="STATUS_TONE[current.status]"
              :label="STATUS_LABEL[current.status]"
            />
          </div>
          <p class="leading-relaxed">{{ requirement?.text ?? current.step }}</p>
          <p class="text-xs text-muted-foreground">
            {{ actorOf(ir, current.from).name }} →
            {{ actorOf(ir, current.to).name }}
            <template v-if="current.answer">
              answers {{ current.answer }}</template
            >
          </p>
          <div v-if="current.changes.length" class="space-y-1 border-t pt-2">
            <p
              v-for="change in current.changes"
              :key="change.path"
              class="break-all font-mono text-xs text-muted-foreground"
            >
              {{ change.path }} {{ show(change.from) }} →
              <span class="text-foreground">{{ show(change.to) }}</span>
            </p>
          </div>
          <div v-if="current.rules.length" class="space-y-1 border-t pt-2">
            <p
              v-for="rule in current.rules"
              :key="rule.id"
              class="flex justify-between gap-2 font-mono text-xs"
            >
              <span class="truncate">{{ rule.id }}</span>
              <span
                :class="
                  rule.value === false
                    ? 'text-destructive'
                    : rule.value
                      ? 'text-success'
                      : 'text-muted-foreground'
                "
              >
                {{
                  rule.value === null
                    ? "applies"
                    : rule.value
                      ? "holds"
                      : "fails"
                }}
              </span>
            </p>
          </div>
          <p class="border-t pt-2 text-xs text-muted-foreground">
            <template v-if="evidence">
              {{ evidence.method }}: {{ evidence.evidence }}
              <span
                :class="
                  evidence.result === 'passed'
                    ? 'text-success'
                    : evidence.result === 'failed'
                      ? 'text-destructive'
                      : 'text-warning'
                "
              >
                {{ evidence.result }}
              </span>
            </template>
            <template v-else
              >Simulated only. No test has run this scenario.</template
            >
          </p>
        </aside>
      </div>
    </template>
  </UiCard>
</template>
