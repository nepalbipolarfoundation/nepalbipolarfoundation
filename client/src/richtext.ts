// ============================================================
// richtext.ts — Tiny rich-text helpers for feedback.
//
// The editor produces simple HTML (bold, italic, underline,
// lists, paragraphs). These helpers check whether it is empty
// and strip anything unsafe before it is shown with v-html.
// ============================================================

const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'ul', 'ol', 'li', 'p', 'br', 'div', 'span',
])

export function sanitizeRichText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?([a-z0-9]+)[^>]*>/gi, (full, tag: string) => {
      const name = tag.toLowerCase()
      if (!ALLOWED_TAGS.has(name)) return ''
      return full.startsWith('</') ? `</${name}>` : `<${name}>`
    })
}

export function isRichTextEmpty(html: string): boolean {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim().length === 0
}
