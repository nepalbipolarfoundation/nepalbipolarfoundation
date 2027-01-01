<!-- ============================================================
  RichTextEditor.vue — Small rich-text editor (contenteditable)
  with a toolbar for bold, italic, underline and lists.
  v-model is the resulting HTML string.
============================================================ -->
<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { isRichTextEmpty } from '../richtext'

const props = defineProps<{ modelValue: string; placeholder?: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: string): void }>()

const el = ref<HTMLDivElement | null>(null)

function sync(): void {
  if (!el.value) return
  const html = el.value.innerHTML
  emit('update:modelValue', isRichTextEmpty(html) ? '' : html)
}

function command(name: string): void {
  el.value?.focus()
  document.execCommand(name, false)
  sync()
}

onMounted(() => {
  if (el.value) el.value.innerHTML = props.modelValue || ''
})

watch(
  () => props.modelValue,
  (value) => {
    if (el.value && el.value.innerHTML !== (value || '')) {
      el.value.innerHTML = value || ''
    }
  },
)
</script>

<template>
  <div class="rich-editor">
    <div class="toolbar" role="toolbar" aria-label="Formatting">
      <button type="button" title="Bold" @mousedown.prevent @click="command('bold')"><strong>B</strong></button>
      <button type="button" title="Italic" @mousedown.prevent @click="command('italic')"><em>I</em></button>
      <button type="button" title="Underline" @mousedown.prevent @click="command('underline')"><u>U</u></button>
      <button type="button" title="Bullet list" @mousedown.prevent @click="command('insertUnorderedList')">• List</button>
      <button type="button" title="Numbered list" @mousedown.prevent @click="command('insertOrderedList')">1. List</button>
    </div>
    <div
      ref="el"
      class="editor"
      contenteditable="true"
      role="textbox"
      aria-multiline="true"
      :data-placeholder="placeholder || ''"
      @input="sync"
      @blur="sync"
    ></div>
  </div>
</template>

<style scoped>
.rich-editor { border: 1px solid #d0d0d0; border-radius: 6px; overflow: hidden; background: #fff; }
.toolbar { display: flex; gap: 0.3rem; padding: 0.35rem; border-bottom: 1px solid #e5e8e6; background: #f7faf8; flex-wrap: wrap; }
.toolbar button { background: #fff; border: 1px solid #d7e2da; border-radius: 4px; padding: 0.2rem 0.5rem; font-size: 0.8rem; color: #2e7d32; cursor: pointer; }
.toolbar button:hover { background: #e8f5e9; }
.editor { min-height: 90px; max-height: 240px; overflow-y: auto; padding: 0.6rem; outline: none; font-size: 0.92rem; line-height: 1.45; }
.editor:empty::before { content: attr(data-placeholder); color: #9a9a9a; pointer-events: none; }
.editor :deep(ul) { margin: 0.3rem 0; padding-left: 1.3rem; }
.editor :deep(ol) { margin: 0.3rem 0; padding-left: 1.3rem; }
.editor :deep(p) { margin: 0.3rem 0; }
</style>
