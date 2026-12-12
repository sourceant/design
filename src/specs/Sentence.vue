<script setup lang="ts">
import { computed } from 'vue'
import type { SpecActor } from './model'
import { ACTOR_LOOK, sentenceParts } from './visuals'

const props = defineProps<{ text: string, actors: SpecActor[] }>()
const parts = computed(() => sentenceParts(props.text, props.actors))
</script>

<template>
  <span><template v-for="(part, index) in parts" :key="index"><span v-if="part.actor" class="font-medium" :class="ACTOR_LOOK[part.actor.type].text">{{ part.text }}</span><template v-else>{{ part.text }}</template></template></span>
</template>
