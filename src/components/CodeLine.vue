<script setup lang="ts">
import type { CodeToken } from '../lib/highlight'

defineProps<{ text: string, tokens?: CodeToken[] | null }>()
</script>

<template>
  <span v-if="tokens" class="code-line"><span v-for="(token, i) in tokens" :key="i" data-t :style="token.htmlStyle">{{ token.content }}</span></span>
  <span v-else>{{ text }}</span>
</template>

<style>
.code-line [data-t] { color: var(--shiki-dark); }
.light .code-line [data-t] { color: var(--shiki-light); }
</style>
