<!-- ============================================================
  PostsAdmin.vue — News posts for a super admin.

  Write, edit and delete the posts shown on the home page.
  The server enforces the same rule (posts.service.ts): only
  SUPER_ADMIN may write; reading is public. The list is paged
  three at a time, like the home page section.
============================================================ -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import feathers, { type Post } from '../feathers'
import { useAuthStore } from '../stores/auth'
import { isRichTextEmpty } from '../richtext'
import RichTextEditor from './RichTextEditor.vue'

const auth = useAuthStore()

const PAGE_SIZE = 3
const posts = ref<Post[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(true)
const error = ref('')
const message = ref('')
const busyId = ref<string | null>(null)

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))

// ---- Create / edit modal ----
const showForm = ref(false)
const editingId = ref<string | null>(null)
const saving = ref(false)
const formError = ref('')
const form = ref({ title: '', body: '', showOnHome: true })

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const result = await feathers.service('posts').find({
      query: { $limit: PAGE_SIZE, $skip: (page.value - 1) * PAGE_SIZE },
    })
    posts.value = result.data
    total.value = result.total
    if (page.value > totalPages.value) page.value = totalPages.value
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load posts.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

function goTo(next: number): void {
  page.value = Math.min(totalPages.value, Math.max(1, next))
  void load()
}

function openCreate(): void {
  editingId.value = null
  form.value = { title: '', body: '', showOnHome: true }
  formError.value = ''
  showForm.value = true
}

function openEdit(post: Post): void {
  editingId.value = post._id
  form.value = { title: post.title, body: post.body, showOnHome: post.showOnHome }
  formError.value = ''
  showForm.value = true
}

async function save(): Promise<void> {
  formError.value = ''
  if (!form.value.title.trim()) {
    formError.value = 'A title is required.'
    return
  }
  if (isRichTextEmpty(form.value.body)) {
    formError.value = 'Write something for the post.'
    return
  }
  saving.value = true
  try {
    const data = { title: form.value.title.trim(), body: form.value.body, showOnHome: form.value.showOnHome }
    if (editingId.value) {
      await feathers.service('posts').patch(editingId.value, data)
      message.value = data.showOnHome ? 'Post updated.' : 'Post updated and hidden from the home page.'
    } else {
      await feathers.service('posts').create(data)
      message.value = data.showOnHome ? 'Post published on the home page.' : 'Post saved and hidden from the home page.'
      page.value = 1
    }
    showForm.value = false
    await load()
  } catch (e) {
    formError.value = e instanceof Error ? e.message : 'Could not save the post.'
  } finally {
    saving.value = false
  }
}

// Checking a post asks for confirmation first; hiding one takes effect at once.
const confirmPost = ref<Post | null>(null)
const confirming = ref(false)
const confirmError = ref('')

function toggleHome(post: Post, event: Event): void {
  const input = event.target as HTMLInputElement
  const next = input.checked
  if (next) {
    // Keep the box unticked until the confirmation is accepted.
    input.checked = false
    confirmPost.value = post
    confirmError.value = ''
    return
  }
  void setShowOnHome(post, false)
}

async function setShowOnHome(post: Post, next: boolean): Promise<void> {
  busyId.value = post._id
  error.value = ''
  message.value = ''
  try {
    const updated = await feathers.service('posts').patch(post._id, { showOnHome: next })
    post.showOnHome = updated.showOnHome
    message.value = updated.showOnHome
      ? `"${post.title}" will show on the home page.`
      : `"${post.title}" is hidden from the home page.`
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not update the post.'
  } finally {
    busyId.value = null
  }
}

function closeConfirm(): void {
  if (confirming.value) return
  confirmPost.value = null
  confirmError.value = ''
}

async function confirmShowOnHome(): Promise<void> {
  const post = confirmPost.value
  if (!post) return
  confirming.value = true
  confirmError.value = ''
  try {
    const updated = await feathers.service('posts').patch(post._id, { showOnHome: true })
    post.showOnHome = updated.showOnHome
    message.value = `"${post.title}" will show on the home page.`
    confirmPost.value = null
  } catch (e) {
    confirmError.value = e instanceof Error ? e.message : 'Could not update the post.'
  } finally {
    confirming.value = false
  }
}

async function remove(post: Post): Promise<void> {
  if (!window.confirm(`Delete the post "${post.title}"? It will disappear from the home page.`)) return
  busyId.value = post._id
  error.value = ''
  try {
    await feathers.service('posts').remove(post._id)
    message.value = 'Post deleted.'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not delete the post.'
  } finally {
    busyId.value = null
  }
}

const date = (value: string): string => new Date(value).toLocaleDateString()
const excerpt = (body: string): string => {
  const text = body.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > 220 ? `${text.slice(0, 220)}…` : text
}
</script>

<template>
  <section>
    <div class="toolbar">
      <h2>Posts</h2>
      <span class="role-note" v-if="auth.isSuperAdmin">Super Admin</span>
      <span class="spacer"></span>
      <button class="primary" @click="openCreate">+ New post</button>
    </div>

    <p class="error" v-if="error">{{ error }}</p>
    <p class="message" v-if="message">{{ message }}</p>
    <p class="hint" v-if="loading">Loading posts...</p>

    <template v-else>
      <div class="table-wrap" v-if="posts.length">
        <table>
          <thead>
            <tr>
              <th class="home-col">Home</th>
              <th>Title</th>
              <th>Preview</th>
              <th>Written</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in posts" :key="p._id" :class="{ hidden: !p.showOnHome }">
              <td class="home-col">
                <label class="home-check" :title="p.showOnHome ? 'Shown on the home page' : 'Hidden from the home page'">
                  <input
                    type="checkbox"
                    :checked="p.showOnHome"
                    :disabled="busyId === p._id"
                    :aria-label="`Show ${p.title} on the home page`"
                    @change="toggleHome(p, $event)"
                  />
                </label>
              </td>
              <td><strong>{{ p.title }}</strong><span class="sub" v-if="p.authorName">by {{ p.authorName }}</span></td>
              <td class="preview">{{ excerpt(p.body) }}</td>
              <td>{{ date(p.createdAt) }}</td>
              <td class="actions">
                <button class="edit" :disabled="busyId === p._id" @click="openEdit(p)">Edit</button>
                <button class="danger" :disabled="busyId === p._id" @click="remove(p)">Delete</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint" v-else>No posts yet. Write the first one — it will appear on the home page.</p>

      <nav class="pager" v-if="totalPages > 1" aria-label="Posts pages">
        <button :disabled="page === 1" @click="goTo(page - 1)">‹ Previous</button>
        <span>Page {{ page }} of {{ totalPages }} ({{ total }} posts)</span>
        <button :disabled="page === totalPages" @click="goTo(page + 1)">Next ›</button>
      </nav>
    </template>

    <!-- Confirm showing a post on the home page -->
    <div v-if="confirmPost" class="overlay" @click.self="closeConfirm">
      <div class="modal confirm" role="dialog" aria-modal="true" aria-label="Show post on the home page">
        <h3>Show this post on the home page?</h3>
        <p class="confirm-text">
          <strong>{{ confirmPost.title }}</strong> will appear in the News &amp; posts section on the home page.
        </p>
        <p class="error" v-if="confirmError">{{ confirmError }}</p>
        <div class="modal-actions">
          <button type="button" class="ghost" :disabled="confirming" @click="closeConfirm">Cancel</button>
          <button type="button" class="primary" :disabled="confirming" @click="confirmShowOnHome">
            {{ confirming ? 'Showing...' : 'Confirm' }}
          </button>
        </div>
      </div>
    </div>

    <!-- New / edit post -->
    <div v-if="showForm" class="overlay" @click.self="showForm = false">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="editingId ? 'Edit post' : 'New post'">
        <h3>{{ editingId ? 'Edit post' : 'New post' }}</h3>
        <form @submit.prevent="save">
          <label for="post-title">Title</label>
          <input id="post-title" v-model.trim="form.title" type="text" maxlength="200" placeholder="Post title" required />
          <label for="post-body">Body</label>
          <RichTextEditor
            id="post-body"
            v-model="form.body"
            placeholder="Write the post…"
          />
          <label class="check-row" for="post-show-home">
            <input id="post-show-home" v-model="form.showOnHome" type="checkbox" />
            Show this post on the home page
          </label>
          <p class="error">{{ formError }}</p>
          <div class="modal-actions">
            <button type="button" class="ghost" @click="showForm = false">Cancel</button>
            <button type="submit" class="primary" :disabled="saving">
              {{ saving ? 'Saving...' : editingId ? 'Save changes' : 'Publish post' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>

<style scoped>
.toolbar { display: flex; align-items: center; gap: 0.8rem; margin-bottom: 1rem; }
.toolbar h2 { margin: 0; color: #2e7d32; }
.spacer { flex: 1; }
.role-note { background: #e8f5e9; color: #2e7d32; font-size: 0.8rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; }
.hint { color: #777; }
.error { color: #c62828; font-size: 0.9rem; }
.message { color: #2e7d32; font-size: 0.9rem; }
.table-wrap { background: #fff; border-radius: 12px; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08); overflow-x: auto; }
table { width: 100%; border-collapse: collapse; min-width: 640px; }
th, td { padding: 0.7rem 0.9rem; text-align: left; border-bottom: 1px solid #eef1ef; font-size: 0.9rem; vertical-align: top; }
th { background: #f3f6f4; color: #4a554f; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
tbody tr:last-child td { border-bottom: none; }
.preview { color: #555; max-width: 420px; }
.home-col { width: 70px; text-align: center; }
.home-check { display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.home-check input { width: 18px; height: 18px; cursor: pointer; accent-color: #2e7d32; }
tbody tr.hidden td { opacity: 0.72; }
.check-row { display: flex; align-items: center; gap: 0.5rem; font-size: 0.88rem; font-weight: 600; margin-top: 0.9rem; cursor: pointer; }
.check-row input { width: auto; margin: 0; accent-color: #2e7d32; }
.sub { display: block; color: #888; font-size: 0.8rem; margin-top: 0.15rem; }
.actions { white-space: nowrap; }
.actions button { padding: 0.35rem 0.7rem; border: none; border-radius: 6px; font-size: 0.8rem; cursor: pointer; margin-right: 0.4rem; }
.actions button:disabled { opacity: 0.6; cursor: not-allowed; }
button.edit { background: #e8f0e9; color: #2e7d32; }
button.danger { background: #fdecea; color: #c62828; }
button.primary { background: #2e7d32; color: #fff; border: none; border-radius: 6px; padding: 0.55rem 1rem; font-size: 0.9rem; cursor: pointer; }
button.primary:disabled { opacity: 0.6; cursor: not-allowed; }
button.ghost { background: #eef1ef; color: #333; border: none; border-radius: 6px; padding: 0.55rem 1rem; font-size: 0.9rem; cursor: pointer; }
.pager { display: flex; align-items: center; justify-content: center; gap: 1rem; margin-top: 1.2rem; color: #555; font-size: 0.9rem; }
.pager button { padding: 0.45rem 0.95rem; border: 1px solid #cfe3d2; border-radius: 999px; background: #fff; color: #2e7d32; font-size: 0.9rem; cursor: pointer; }
.pager button:disabled { opacity: 0.45; cursor: not-allowed; }
.overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); display: flex; align-items: center; justify-content: center; padding: 1rem; z-index: 10; }
.modal { background: #fff; border-radius: 12px; padding: 1.5rem; width: 100%; max-width: 560px; max-height: calc(100vh - 2rem); overflow-y: auto; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2); }
.modal h3 { margin: 0 0 0.5rem; }
.modal label { display: block; font-size: 0.85rem; font-weight: 600; margin: 0.8rem 0 0.3rem; }
.modal input, .modal textarea { width: 100%; padding: 0.6rem; border: 1px solid #d0d0d0; border-radius: 6px; font: inherit; box-sizing: border-box; }
.confirm { max-width: 440px; }
.confirm-text { margin: 0.4rem 0 0; color: #4a554f; font-size: 0.92rem; }
.modal-actions { display: flex; justify-content: flex-end; gap: 0.6rem; margin-top: 1.2rem; }
</style>
