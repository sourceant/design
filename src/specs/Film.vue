<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import {
  ChevronDown,
  ListTree,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-vue-next";
import {
  STAGE,
  hasRail,
  frameAt,
  iconMarkup,
  layout,
  outcomeTone,
  pathRows,
  reel,
} from "./film";

const props = defineProps({
  ir: { type: Object, required: true },
  autoplay: { type: Boolean, default: false },
  narration: { type: Object, default: null },
  clip: { type: Function, default: null },
});
const scenario = defineModel("scenario", { type: String, default: "" });

const TONE_TEXT = {
  good: "text-success",
  bad: "text-destructive",
  warn: "text-warning",
  neutral: "text-muted-foreground",
};
const TONE_BG = {
  good: "bg-success",
  bad: "bg-destructive",
  warn: "bg-warning",
  neutral: "bg-muted-foreground",
};
const TONE_SOFT = {
  good: "border-success/40 bg-success/10 text-success",
  bad: "border-destructive/40 bg-destructive/10 text-destructive",
  warn: "border-warning/40 bg-warning/10 text-warning",
  neutral: "border-border bg-muted text-muted-foreground",
};
const BEAT_TICK = {
  title: "bg-muted-foreground/30",
  step: "bg-primary/60",
  blocked: "bg-destructive",
  decision: "bg-warning",
  answer: "bg-warning",
  goto: "bg-muted-foreground/60",
  end: "bg-foreground/70",
  stop: "bg-destructive",
};
const SPEEDS = [0.5, 1, 1.5, 2];

const runs = computed(() => props.ir.runs ?? []);
const run = computed(
  () =>
    runs.value.find((one) => one.scenario === scenario.value) ??
    runs.value[0] ??
    null,
);
const stage = computed(() => layout(props.ir));
const lines = computed(() => {
  const said = props.narration?.runs?.[run.value?.scenario] ?? [];
  return Object.fromEntries(said.map((line) => [line.key, line]));
});
const film = computed(() =>
  run.value
    ? reel(
        props.ir,
        run.value,
        Object.fromEntries(
          Object.values(lines.value).map((line) => [line.key, line.seconds * 1000]),
        ),
      )
    : null,
);
const time = ref(0);
const playing = ref(false);
const speed = ref(1);
const pathOpen = ref(false);
const voice = ref(false);
const canSpeak = computed(() => !!props.clip && Object.keys(lines.value).length > 0);
let speaking = null;
let audio = null;
const urls = new Map();
const reduced = ref(false);
const frame = computed(() =>
  film.value
    ? frameAt(props.ir, stage.value, film.value, time.value, {
        zoom: !reduced.value,
      })
    : null,
);
const rows = computed(() =>
  film.value && frame.value
    ? pathRows(props.ir, film.value, frame.value.beat.index)
    : [],
);
const brand = computed(() => props.ir.look.brand);
const actorName = (id) =>
  props.ir.actors.find((one) => one.id === id)?.name ?? id;
const scenarioTitle = (id) =>
  props.ir.scenarios.find((one) => one.id === id)?.title || id;
const runTone = (one) =>
  one.passed ? outcomeTone(props.ir, one.flow, one.outcome) : "bad";
const icon = (name, size = 20) => iconMarkup(props.ir, name, size);

const box = ref(null);
const bar = ref(null);
const scale = ref(1);
const room = ref(0);

function fit() {
  const width = room.value;
  if (!width) return;
  const chrome = (bar.value?.offsetHeight ?? 48) + 16;
  const top = (box.value?.getBoundingClientRect().top ?? 0) + window.scrollY;
  const above = Math.min(Math.max(0, top), window.innerHeight * 0.4);
  const tall = Math.max(240, window.innerHeight - above - chrome);
  scale.value = Math.min(width / STAGE.width, tall / STAGE.height);
}
let observer = null;
let raf = 0;
let last = 0;

onMounted(() => {
  reduced.value =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  observer = new ResizeObserver(([entry]) => {
    room.value = entry.contentRect.width;
    fit();
  });
  if (box.value) observer.observe(box.value);
  window.addEventListener("resize", fit);
  if (props.autoplay) play();
});
onUnmounted(() => {
  observer?.disconnect();
  for (const url of urls.values()) url.then((one) => URL.revokeObjectURL?.(one)).catch(() => {});
  window.removeEventListener("resize", fit);
  pause();
});

watch(
  runs,
  (value) => {
    if (!value.some((one) => one.scenario === scenario.value))
      scenario.value = value[0]?.scenario ?? "";
  },
  { immediate: true },
);
watch(scenario, () => {
  time.value = 0;
  pathOpen.value = false;
});

async function source(name) {
  if (!urls.has(name)) urls.set(name, props.clip(name));
  return urls.get(name);
}
function speak(index) {
  hush();
  const beat = film.value?.beats[index];
  const line = beat && lines.value[beat.key];
  if (!line) return;
  const mine = { index, done: false, since: performance.now(), started: false };
  speaking = mine;
  source(line.clip)
    .then((url) => {
      if (speaking !== mine) return;
      audio = audio ?? new Audio();
      audio.src = url;
      audio.playbackRate = speed.value;
      audio.onplaying = () => (mine.started = true);
      audio.onended = audio.onerror = () => (mine.done = true);
      return audio.play();
    })
    .catch(() => (mine.done = true));
}
function hush() {
  speaking = null;
  audio?.pause();
}
function held(next) {
  const beat = frame.value?.beat;
  if (!voice.value || !speaking || !beat || speaking.index !== beat.index || speaking.done) return next;
  if (!speaking.started && performance.now() - speaking.since > 1500) return next;
  return Math.min(next, beat.t0 + beat.dur - 1);
}
watch(
  () => frame.value?.beat.index,
  (index) => {
    if (playing.value && voice.value && index != null) speak(index);
  },
);
watch(speed, (value) => {
  if (audio) audio.playbackRate = value;
});
watch(voice, (on) => {
  if (!on) hush();
  else if (playing.value && frame.value) speak(frame.value.beat.index);
});

function loop(now) {
  if (!playing.value || !film.value) return;
  time.value = Math.min(
    film.value.total,
    held(time.value + (now - last) * speed.value),
  );
  last = now;
  if (time.value >= film.value.total) {
    playing.value = false;
    return;
  }
  raf = requestAnimationFrame(loop);
}
function play() {
  if (!film.value) return;
  if (time.value >= film.value.total - 1) time.value = 0;
  playing.value = true;
  last = performance.now();
  if (voice.value && frame.value) speak(frame.value.beat.index);
  raf = requestAnimationFrame(loop);
}
function pause() {
  playing.value = false;
  hush();
  cancelAnimationFrame(raf);
}
const toggle = () => (playing.value ? pause() : play());
function jump(index) {
  pause();
  const beats = film.value.beats;
  const beat = beats[Math.max(0, Math.min(beats.length - 1, index))];
  time.value = beat.t0 + beat.dur * 0.82;
}
const step = (by) => jump((frame.value?.beat.index ?? 0) + by);
function seek(event) {
  pause();
  const rect = event.currentTarget.getBoundingClientRect();
  time.value =
    ((event.clientX - rect.left) / rect.width) * (film.value?.total ?? 0);
}
function choose(id) {
  if (!id) return;
  scenario.value = id;
  requestAnimationFrame(play);
}
function keys(event) {
  if (event.target.closest("select, input, textarea")) return;
  if (event.key === "ArrowRight") step(1);
  else if (event.key === "ArrowLeft") step(-1);
  else if (event.key === " ") toggle();
  else return;
  event.preventDefault();
}

const world = computed(() => {
  const c = frame.value?.camera ?? { scale: 1, x: 0, y: 0 };
  return `translate(${c.x}px, ${c.y}px) scale(${c.scale})`;
});
const at = (b) => ({
  left: `${b.x}px`,
  top: `${b.y}px`,
  width: `${b.w}px`,
  height: `${b.h}px`,
});
const active = (id) => frame.value?.active.includes(id);
const dim = (id) =>
  frame.value?.active.length && !frame.value.active.includes(id);
const hopPath = computed(() => {
  const points = frame.value?.hop?.path ?? [];
  return points.length > 1 ? `M${points.map((one) => one.join(",")).join(" L")}` : "";
});
const drawn = computed(() => {
  const f = frame.value;
  if (!f?.hop || f.hop.self) return 0;
  return Math.max(0, Math.min(1, (f.progress - 0.05) / 0.55));
});
const screenOf = (id) => frame.value?.screens.find((one) => one.actor === id);
const cardsAt = (id) => frame.value?.cards.filter((one) => one.actor === id) ?? [];
const shelfCards = (place) =>
  (frame.value?.cards ?? []).filter(
    (card) => props.ir.look.actors[card.actor]?.place === place,
  );
const stampsOf = (id) => frame.value?.stamps.filter((one) => one.actor === id) ?? [];
const typedText = (text, typed) =>
  typed == null ? text : text.slice(0, Math.round(text.length * typed));
const whatIf = (other) => {
  const text = other.text.charAt(0).toLowerCase() + other.text.slice(1);
  const when = ["Yes", "No"].includes(other.answer)
    ? `If ${other.answer.toLowerCase()}`
    : other.answer;
  return `${when}: ${text}`;
};
const dots = (value) => "•".repeat(Math.max(0, Math.min(24, Number(value) || 0)));
function read(shown) {
  const raw = shown.value;
  const word = shown.words?.[String(raw)];
  if (word) return word;
  if (raw === null || raw === undefined) return "none";
  if (typeof raw === "boolean") return raw ? "yes" : "no";
  return `${raw}${shown.unit ? ` ${shown.unit}` : ""}`;
}
const pips = (shown) =>
  Array.from({ length: shown.of ?? Math.max(1, Number(shown.value) || 0) }, (_, i) => i < Number(shown.value));
const items = (shown) => Math.max(0, Math.min(12, Number(shown.value) || 0));
const PLACE_FRAME = {
  device: "rounded-[28px] border bg-muted/25",
  browser: "rounded-xl border bg-muted/25",
  terminal: "rounded-xl border bg-muted/40",
  room: "rounded-2xl border bg-primary/[0.04]",
  cloud: "rounded-[40px] border border-dashed bg-transparent",
  plain: "rounded-xl",
};
</script>

<template>
  <section
    class="overflow-hidden rounded-xl border bg-card text-card-foreground"
    tabindex="0"
    aria-label="Scenario film"
    @keydown="keys"
  >
    <p v-if="!run" class="p-6 text-sm text-muted-foreground">
      No scenarios to play.
    </p>
    <template v-else>
      <div ref="box" class="w-full bg-background">
      <div class="relative mx-auto overflow-hidden" :style="{ width: `${STAGE.width * scale}px`, height: `${STAGE.height * scale}px` }">
        <div
          class="absolute left-0 top-0 origin-top-left"
          :style="{ width: `${STAGE.width}px`, height: `${STAGE.height}px`, transform: `scale(${scale})` }"
        >
          <div
            class="absolute left-0 top-0 origin-top-left will-change-transform"
            :style="{ width: `${stage.width}px`, height: `${stage.height}px`, transform: world }"
          >
            <div
              v-for="place in stage.places"
              :key="place.id"
              class="absolute"
              :class="PLACE_FRAME[place.frame] ?? PLACE_FRAME.plain"
              :style="at(place.box)"
            >
              <div class="flex items-center gap-2 px-4 pt-3 text-[13px] font-medium text-muted-foreground">
                <span v-if="place.icon" class="inline-flex" v-html="icon(place.icon, 18)" />
                <span class="truncate">{{ place.name }}</span>
              </div>
            </div>

            <div
              v-for="place in stage.places.filter((one) => one.shelf)"
              :key="`shelf-${place.id}`"
              class="absolute flex flex-col gap-2 overflow-hidden"
              :style="at(place.shelf)"
            >
              <TransitionGroup name="film-card">
                <div
                  v-for="(card, i) in shelfCards(place.id)"
                  :key="`${card.actor}-${i}`"
                  class="flex items-center gap-2.5 rounded-lg border bg-card px-3 py-2 shadow-sm"
                  :class="card.fresh ? 'ring-2 ring-primary/40' : ''"
                >
                  <span class="inline-flex shrink-0" v-html="icon(card.icon, 22)" />
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-[13px] font-medium">{{ card.label }}</span>
                    <span class="block truncate text-[11px] text-muted-foreground">at {{ actorName(card.actor) }}</span>
                  </span>
                  <span
                    v-if="card.answer"
                    class="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium"
                    :class="TONE_SOFT[card.answer.tone]"
                  >{{ card.answer.text }}</span>
                </div>
              </TransitionGroup>
            </div>

            <template v-for="slot in stage.actors" :key="slot.id">
              <div
                class="absolute transition-opacity duration-500"
                :class="dim(slot.id) ? 'opacity-45' : 'opacity-100'"
                :style="at(slot.box)"
              >
                <div
                  v-if="slot.kind === 'screen'"
                  class="flex h-full w-full flex-col overflow-hidden border-[6px] shadow-lg transition-shadow"
                  :class="[
                    slot.screen === 'phone' ? 'rounded-[30px] border-foreground/85' : slot.screen === 'tablet' ? 'rounded-[22px] border-[10px] border-foreground/85' : 'rounded-xl border-foreground/80',
                    active(slot.id) ? 'shadow-primary/30 ring-4 ring-primary/30' : '',
                    slot.screen === 'terminal' ? 'bg-zinc-950 text-zinc-100' : 'bg-background',
                  ]"
                >
                  <div
                    v-if="slot.screen === 'browser'"
                    class="flex items-center gap-1.5 border-b bg-muted px-2 py-1.5"
                  >
                    <span v-for="n in 3" :key="n" class="h-2 w-2 rounded-full bg-muted-foreground/40" />
                    <span class="ml-2 flex min-w-0 flex-1 items-center gap-1.5 truncate rounded bg-background px-2 py-0.5 text-[10px] text-muted-foreground">
                      <span v-if="brand?.icon" class="inline-flex" v-html="icon(brand.icon, 11)" />
                      {{ brand?.name ?? actorName(slot.id) }}
                    </span>
                  </div>
                  <div
                    v-else-if="slot.screen === 'phone' || slot.screen === 'tablet'"
                    class="flex items-center justify-between px-4 pb-1 pt-2 text-[9px] font-semibold"
                  >
                    <span>9:41</span>
                    <span class="h-3.5 w-14 rounded-full bg-foreground/85" />
                    <span class="flex items-center gap-1">
                      <span v-if="brand?.icon" class="inline-flex" v-html="icon(brand.icon, 10)" />
                    </span>
                  </div>
                  <div
                    v-else
                    class="flex items-center gap-1.5 border-b border-zinc-800 px-2 py-1 font-mono text-[10px] text-zinc-400"
                  >
                    <span v-for="n in 3" :key="n" class="h-2 w-2 rounded-full bg-zinc-700" />
                    <span class="ml-2 truncate">{{ actorName(slot.id) }}</span>
                  </div>

                  <Transition name="film-screen" mode="out-in">
                    <div
                      v-if="screenOf(slot.id)"
                      :key="screenOf(slot.id).screen.title + (screenOf(slot.id).sentence ? 's' : '')"
                      class="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3.5 py-3 text-[12px]"
                      :class="slot.screen === 'terminal' ? 'font-mono' : ''"
                    >
                      <p v-if="brand && slot.screen === 'phone'" class="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{{ brand.name }}</p>
                      <p class="text-[15px] font-semibold leading-tight">{{ screenOf(slot.id).screen.title }}</p>
                      <template v-for="(part, i) in screenOf(slot.id).screen.parts" :key="i">
                        <p v-if="part.type === 'title'" class="pt-1 text-[13px] font-semibold">{{ part.texts[0] }}</p>
                        <p
                          v-else-if="part.type === 'text'"
                          class="leading-snug"
                          :class="screenOf(slot.id).sentence ? 'italic text-muted-foreground' : 'text-muted-foreground'"
                        >{{ part.texts[0] }}</p>
                        <p v-else-if="part.type === 'note'" class="rounded-md border border-success/40 bg-success/10 px-2 py-1.5 text-success">{{ part.texts[0] }}</p>
                        <p v-else-if="part.type === 'error'" class="rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1.5 text-destructive">{{ part.texts[0] }}</p>
                        <label v-else-if="part.type === 'field'" class="block">
                          <span class="text-[10px] font-medium text-muted-foreground">{{ part.texts[0] }}</span>
                          <span class="mt-0.5 flex h-7 items-center rounded-md border bg-background px-2 text-[12px]">
                            {{ typedText(part.from ? String(part.value ?? "") : part.texts[1] ?? "", screenOf(slot.id).typed) }}<span
                              v-if="screenOf(slot.id).typed != null && screenOf(slot.id).typed < 1"
                              class="ml-px inline-block h-3.5 w-px animate-pulse bg-foreground"
                            />
                          </span>
                        </label>
                        <label v-else-if="part.type === 'secret'" class="block">
                          <span class="text-[10px] font-medium text-muted-foreground">{{ part.texts[0] }}</span>
                          <span class="mt-0.5 flex h-7 items-center rounded-md border bg-background px-2 tracking-widest">{{ dots(part.value) }}</span>
                        </label>
                        <span v-else-if="part.type === 'button'" class="mt-1 rounded-md bg-primary px-3 py-1.5 text-center text-[12px] font-medium text-primary-foreground">{{ part.texts[0] }}</span>
                        <span v-else-if="part.type === 'link'" class="text-[12px] text-primary underline-offset-2 hover:underline">{{ part.texts[0] }}</span>
                        <div v-else-if="part.type === 'item'" class="flex items-center gap-2 rounded-md border px-2 py-1.5">
                          <span v-if="part.icon" class="inline-flex" v-html="icon(part.icon, 16)" />
                          <span class="truncate">{{ part.texts[0] }}</span>
                        </div>
                        <div v-else-if="part.type === 'message'" class="rounded-md border px-2 py-1.5">
                          <p class="flex justify-between gap-2 text-[10px] text-muted-foreground"><span class="truncate font-medium text-foreground">{{ part.texts[0] }}</span></p>
                          <p class="truncate font-medium">{{ part.texts[1] }}</p>
                          <p v-if="part.texts[2]" class="line-clamp-2 text-muted-foreground">{{ part.texts[2] }}</p>
                        </div>
                        <div v-else-if="part.type === 'progress'">
                          <p class="flex justify-between text-[10px] text-muted-foreground"><span>{{ part.texts[0] }}</span><span>{{ part.value }}/{{ part.of }}</span></p>
                          <span class="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                            <span class="block h-full rounded-full bg-primary transition-all duration-700" :style="{ width: `${Math.min(100, (Number(part.value) / (part.of || 1)) * 100)}%` }" />
                          </span>
                        </div>
                        <p v-else-if="part.type === 'line'" class="whitespace-pre-wrap text-[11px] leading-snug">{{ part.texts[0] }}</p>
                      </template>
                    </div>
                    <div v-else class="flex flex-1 items-center justify-center opacity-40" v-html="icon(ir.look.actors[slot.id]?.icon, 40)" />
                  </Transition>
                </div>

                <div v-else class="flex h-full w-full flex-col items-center">
                  <div
                    class="flex aspect-square w-full shrink-0 items-center justify-center border bg-card shadow-sm transition-all duration-300"
                    :class="[
                      slot.kind === 'person' ? 'rounded-full' : 'rounded-2xl',
                      active(slot.id) ? 'scale-[1.04] border-primary/60 shadow-md ring-4 ring-primary/20' : '',
                    ]"
                    v-html="icon(ir.look.actors[slot.id]?.icon, Math.round(slot.box.w * 0.5))"
                  />
                  <p class="mt-1.5 w-[160%] shrink-0 truncate text-center text-[13px] font-medium leading-tight">{{ actorName(slot.id) }}</p>
                  <p v-if="ir.look.actors[slot.id]?.caption" class="w-[160%] shrink-0 truncate text-center text-[11px] text-muted-foreground">{{ ir.look.actors[slot.id].caption }}</p>
                </div>

                <div class="pointer-events-none absolute right-0 top-0 z-10 flex -translate-y-1/2 translate-x-1/3 flex-col items-start gap-1">
                  <TransitionGroup name="film-stamp">
                    <span
                      v-for="stamp in stampsOf(slot.id)"
                      :key="stamp.text"
                      class="rounded-full bg-card shadow-sm"
                    ><span
                      class="block whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium"
                      :class="TONE_SOFT[stamp.tone]"
                    >{{ stamp.text }}</span></span>
                  </TransitionGroup>
                </div>
              </div>
            </template>

            <svg
              v-if="frame?.hop?.visible && !frame.hop.self"
              class="pointer-events-none absolute inset-0 overflow-visible"
              :width="stage.width"
              :height="stage.height"
              aria-hidden="true"
            >
              <path :d="hopPath" fill="none" class="stroke-primary/15" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" />
              <path
                :d="hopPath"
                fill="none"
                class="stroke-primary"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                pathLength="1"
                stroke-dasharray="1"
                :stroke-dashoffset="1 - drawn"
              />
            </svg>
            <div
              v-if="frame?.hop?.visible"
              class="pointer-events-none absolute flex max-w-[280px] -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-[13px] font-medium shadow-lg"
              :style="{ left: `${frame.hop.at.x}px`, top: `${frame.hop.at.y}px` }"
            >
              <span v-if="frame.hop.icon" class="inline-flex shrink-0" v-html="icon(frame.hop.icon, 20)" />
              <span class="truncate">{{ frame.hop.label }}</span>
            </div>
            <Transition name="film-note" mode="out-in">
              <div
                v-if="frame?.note"
                :key="frame.beat.index"
                class="absolute rounded-2xl border bg-card px-4 py-3 shadow-xl"
                :class="frame.note.tone === 'bad' ? 'border-destructive/50' : ''"
                :style="{ left: `${frame.note.box.x}px`, top: `${frame.note.box.y}px`, width: `${frame.note.box.w}px` }"
                aria-live="polite"
              >
                <p class="truncate font-mono text-[11px] text-muted-foreground">{{ frame.note.id }}</p>
                <p class="mt-0.5 text-[17px] font-medium leading-snug" :class="frame.note.tone === 'bad' ? 'text-destructive' : ''">{{ frame.note.text }}</p>
                <p v-if="frame.note.say" class="mt-1.5 text-[14px] italic text-muted-foreground">“{{ frame.note.say }}”</p>
                <p v-if="frame.note.rules.length" class="mt-2 flex flex-wrap gap-1.5">
                  <span
                    v-for="rule in frame.note.rules"
                    :key="rule.text"
                    class="rounded-full border px-2 py-0.5 text-[11px]"
                    :class="TONE_SOFT[rule.checked ? 'good' : 'neutral']"
                  >{{ rule.text }}</span>
                </p>
              </div>
            </Transition>
            <Transition name="film-note">
            <div
              v-if="frame?.overlay?.type === 'checks' && frame.overlay.box"
              key="checks"
              class="absolute rounded-2xl border bg-card p-3 shadow-xl"
              :style="{ left: `${frame.overlay.box.x}px`, top: `${frame.overlay.box.y}px`, width: `${frame.overlay.box.w}px` }"
              aria-live="polite"
            >
              <p class="px-1 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Checks</p>
              <TransitionGroup tag="ol" name="film-row" class="space-y-1.5">
                <li
                  v-for="row in frame.overlay.rows"
                  :key="row.key"
                  class="rounded-xl border px-3 transition-colors duration-300"
                  :class="row.now ? 'border-foreground/25 bg-muted/40 py-2' : 'border-transparent py-1 opacity-70'"
                >
                  <div class="flex items-start gap-3">
                    <p class="min-w-0 flex-1 text-[15px] font-medium leading-snug">{{ row.question }}</p>
                    <span
                      class="shrink-0 rounded-full border px-2.5 py-0.5 text-[13px] font-semibold transition-all duration-300"
                      :class="row.answer ? 'border-foreground/30 bg-background' : 'border-dashed text-muted-foreground'"
                    >{{ row.answer ?? "…" }}</span>
                  </div>
                  <p v-if="row.now && row.reasons.length" class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-muted-foreground">
                    <span v-for="reason in row.reasons" :key="reason.path">{{ reason.label }}: <span class="font-medium text-foreground">{{ reason.value }}</span></span>
                  </p>
                  <div v-if="row.now && row.answer" class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px]">
                    <span class="flex items-center gap-1.5 font-medium" :class="TONE_TEXT[row.goes.tone] === TONE_TEXT.neutral ? 'text-foreground' : TONE_TEXT[row.goes.tone]">
                      <span class="h-1.5 w-1.5 rounded-full" :class="row.goes.tone === 'neutral' ? 'bg-foreground' : TONE_BG[row.goes.tone]" />{{ row.goes.text }}
                    </span>
                    <span v-if="row.other" class="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                      <span class="truncate">{{ whatIf(row.other) }}</span>
                      <button
                        v-if="row.other.scenario"
                        type="button"
                        class="shrink-0 rounded-md px-1.5 py-0.5 font-medium text-primary hover:bg-primary/10"
                        @click="choose(row.other.scenario)"
                      >Watch</button>
                    </span>
                  </div>
                </li>
              </TransitionGroup>
            </div>
            </Transition>
          </div>

          <aside
            v-if="frame?.values.length"
            class="absolute bottom-0 right-0 top-0 space-y-2.5 overflow-hidden border-l bg-card px-4 py-4"
            :style="{ width: `${STAGE.rail}px` }"
            aria-label="State"
          >
            <div v-for="shown in frame.values" :key="shown.path" class="text-[12px]">
              <p class="flex items-center gap-1.5 text-muted-foreground">
                <span v-if="shown.icon" class="inline-flex" v-html="icon(shown.icon, 14)" />
                <span class="truncate">{{ shown.label }}</span>
              </p>
              <p class="mt-0.5 flex items-center gap-1.5 font-medium transition-colors" :class="shown.changed ? 'text-primary' : ''">
                <template v-if="shown.as === 'pips'">
                  <span v-for="(on, i) in pips(shown)" :key="i" class="h-2.5 w-2.5 rounded-full border" :class="on ? 'border-primary bg-primary' : 'border-border'" />
                </template>
                <template v-else-if="shown.as === 'items'">
                  <span v-for="i in items(shown)" :key="i" class="inline-flex" v-html="icon(shown.icon, 14)" />
                  <span v-if="!items(shown)" class="text-muted-foreground">none</span>
                </template>
                <template v-else-if="shown.as === 'flag'">
                  <span class="h-2 w-2 rounded-full" :class="shown.value ? 'bg-success' : 'bg-muted-foreground'" />
                  {{ read(shown) }}
                </template>
                <template v-else>
                  <span v-if="shown.was !== undefined" class="text-muted-foreground line-through">{{ read({ ...shown, value: shown.was }) }}</span>
                  <span class="truncate font-mono">{{ read(shown) }}</span>
                </template>
              </p>
            </div>
          </aside>

          <Transition name="film-overlay">
            <div
              v-if="frame?.overlay?.type === 'title'"
              key="title"
              class="absolute inset-0 flex items-center justify-center bg-background/70 backdrop-blur-sm"
            >
              <div class="max-w-[640px] text-center">
                <p class="text-[13px] font-medium uppercase tracking-widest text-muted-foreground">{{ run.flow }}</p>
                <p class="mt-2 text-[34px] font-semibold leading-tight">{{ frame.overlay.title }}</p>
                <p class="mt-3 text-[16px] text-muted-foreground">{{ frame.overlay.text }}</p>
              </div>
            </div>
            <div
              v-else-if="frame?.overlay && (frame.overlay.type === 'outcome' || frame.overlay.type === 'stop')"
              key="end"
              class="absolute inset-x-0 bottom-6 flex justify-center"
              :style="{ right: `${hasRail(ir) ? STAGE.rail : 0}px` }"
            >
              <div class="w-[460px] rounded-2xl border bg-card p-5 text-center shadow-2xl">
                <span class="mx-auto flex h-11 w-11 items-center justify-center rounded-full" :class="TONE_SOFT[frame.overlay.tone]">
                  <span class="h-3 w-3 rounded-full" :class="TONE_BG[frame.overlay.tone]" />
                </span>
                <p class="mt-3 text-[26px] font-semibold" :class="TONE_TEXT[frame.overlay.tone]">{{ frame.overlay.title }}</p>
                <p class="mt-1 text-[15px] text-muted-foreground">{{ frame.overlay.text }}</p>
                <div class="mt-3 flex flex-wrap justify-center gap-1.5">
                  <span
                    v-for="check in frame.overlay.checks"
                    :key="check.text"
                    class="rounded-full border px-2.5 py-0.5 text-[12px] font-medium"
                    :class="TONE_SOFT[check.held ? 'good' : 'bad']"
                  >{{ check.text }}</span>
                </div>
              </div>
            </div>
          </Transition>

          <Transition name="film-panel">
            <aside
              v-if="pathOpen"
              class="absolute bottom-0 right-0 top-0 w-[360px] overflow-y-auto border-l bg-card/97 p-4 shadow-2xl backdrop-blur"
              aria-label="Path"
            >
              <p class="mb-2 text-[13px] font-semibold">{{ run.flow }}</p>
              <ol class="space-y-0.5">
                <li
                  v-for="row in rows"
                  :key="row.key"
                  class="rounded-md py-1 pr-2 text-[12px]"
                  :style="{ paddingLeft: `${8 + row.depth * 16}px` }"
                  :class="[
                    row.state === 'now' ? 'bg-primary/10' : '',
                    row.state === 'ahead' || row.state === 'skipped' ? 'opacity-55' : '',
                  ]"
                >
                  <span class="flex items-center gap-1.5">
                    <span
                      class="h-1.5 w-1.5 shrink-0 rounded-full"
                      :class="row.state === 'blocked' ? 'bg-destructive' : row.type === 'end' ? TONE_BG[row.tone] : row.state === 'done' || row.state === 'now' || row.state === 'taken' ? 'bg-primary' : 'bg-muted-foreground/40'"
                    />
                    <span class="truncate" :class="row.type === 'end' ? ['font-semibold', TONE_TEXT[row.tone]] : row.type === 'branch' ? 'font-medium' : ''">{{ row.text }}</span>
                    <span v-if="row.leads" class="shrink-0 text-muted-foreground">→ {{ row.leads }}</span>
                  </span>
                  <span v-if="row.sub" class="block truncate pl-3 text-muted-foreground">{{ row.sub }}</span>
                  <button
                    v-if="row.scenario"
                    type="button"
                    class="ml-3 text-[11px] text-primary hover:underline"
                    @click="choose(row.scenario)"
                  >Play {{ row.scenario }}</button>
                </li>
              </ol>
            </aside>
          </Transition>
        </div>
      </div>

      </div>

      <div ref="bar" class="flex flex-wrap items-center gap-2 border-t bg-muted/30 px-3 py-2">
        <label class="relative inline-flex h-8 min-w-0 max-w-full items-center gap-2 rounded-lg border bg-background pl-2.5 pr-8 text-sm" :title="scenarioTitle(run.scenario)">
          <span class="h-2 w-2 shrink-0 rounded-full" :class="TONE_BG[runTone(run)]" aria-hidden="true" />
          <select v-model="scenario" aria-label="Scenario" class="min-w-0 cursor-pointer appearance-none truncate bg-transparent text-xs outline-none">
            <option v-for="one in runs" :key="one.scenario" :value="one.scenario">{{ scenarioTitle(one.scenario) }}</option>
          </select>
          <ChevronDown class="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
        </label>
        <div class="flex items-center gap-0.5">
          <button type="button" class="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted disabled:opacity-40" aria-label="Back" :disabled="!frame || frame.beat.index === 0" @click="step(-1)">
            <SkipBack class="h-4 w-4" />
          </button>
          <button type="button" class="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground" :aria-label="playing ? 'Pause' : 'Play'" @click="toggle">
            <Pause v-if="playing" class="h-4 w-4" />
            <RotateCcw v-else-if="film && time >= film.total - 1" class="h-4 w-4" />
            <Play v-else class="h-4 w-4" />
          </button>
          <button type="button" class="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted disabled:opacity-40" aria-label="Forward" :disabled="!frame || frame.beat.index >= film.beats.length - 1" @click="step(1)">
            <SkipForward class="h-4 w-4" />
          </button>
        </div>
        <div class="relative h-8 min-w-[120px] flex-1 cursor-pointer" role="slider" aria-label="Time" :aria-valuenow="Math.round(time)" aria-valuemin="0" :aria-valuemax="film?.total" @click="seek">
          <div class="absolute inset-x-0 top-1/2 flex h-1.5 -translate-y-1/2 gap-px overflow-hidden rounded-full">
            <span
              v-for="beat in film?.beats ?? []"
              :key="beat.index"
              class="h-full"
              :class="[BEAT_TICK[beat.type], beat.t0 > time ? 'opacity-30' : '']"
              :style="{ width: `${(beat.dur / film.total) * 100}%` }"
              :title="beat.event?.step ?? beat.event?.outcome ?? beat.type"
            />
          </div>
          <span class="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground shadow" :style="{ left: `${film ? (time / film.total) * 100 : 0}%` }" />
        </div>
        <button
          type="button"
          class="h-8 rounded-md px-2 font-mono text-xs tabular-nums text-muted-foreground hover:bg-muted"
          aria-label="Speed"
          @click="speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]"
        >{{ speed }}×</button>
        <button
          type="button"
          class="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-muted"
          :class="pathOpen ? 'bg-muted text-foreground' : 'text-muted-foreground'"
          :aria-pressed="pathOpen"
          @click="pathOpen = !pathOpen"
        ><ListTree class="h-4 w-4" />Path</button>
        <button
          v-if="canSpeak"
          type="button"
          class="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs hover:bg-muted"
          :class="voice ? 'bg-muted text-foreground' : 'text-muted-foreground'"
          :aria-pressed="voice"
          @click="voice = !voice"
        ><Volume2 v-if="voice" class="h-4 w-4" /><VolumeX v-else class="h-4 w-4" />Voice</button>
        <slot name="controls" />
      </div>
    </template>
  </section>
</template>

<style scoped>
.film-overlay-enter-active,
.film-overlay-leave-active,
.film-panel-enter-active,
.film-panel-leave-active,
.film-screen-enter-active,
.film-screen-leave-active,
.film-stamp-enter-active,
.film-card-enter-active,
.film-row-enter-active,
.film-note-enter-active,
.film-note-leave-active {
  transition: opacity 0.35s ease, transform 0.35s ease;
}
.film-note-enter-from,
.film-note-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
.film-row-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.film-overlay-enter-from,
.film-overlay-leave-to,
.film-stamp-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}
.film-screen-enter-from {
  opacity: 0;
  transform: translateX(14px);
}
.film-screen-leave-to {
  opacity: 0;
  transform: translateX(-14px);
}
.film-panel-enter-from,
.film-panel-leave-to {
  opacity: 0;
  transform: translateX(24px);
}
.film-card-enter-from {
  opacity: 0;
  transform: translateY(12px) scale(0.96);
}
@media (prefers-reduced-motion: reduce) {
  .film-overlay-enter-active,
  .film-overlay-leave-active,
  .film-panel-enter-active,
  .film-panel-leave-active,
  .film-screen-enter-active,
  .film-screen-leave-active,
  .film-stamp-enter-active,
  .film-card-enter-active {
    transition: none;
  }
}
</style>
