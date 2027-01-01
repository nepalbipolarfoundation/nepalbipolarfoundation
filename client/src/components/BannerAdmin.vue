<!-- ============================================================
  BannerAdmin.vue — Manage the home page banners (super admin).

  Every banner is kept as a row, so past banners stay in the
  list and can be edited or turned back on. Only one banner may
  be on at a time: switching one on switches every other off.
  The enabled banner shows on the home page under the member
  count.
============================================================ -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import feathers, { type Banner } from '../feathers'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()

const loading = ref(true)
const saving = ref(false)
const busyId = ref('')
const error = ref('')
const message = ref('')

const banners = ref<Banner[]>([])

// Three banners per page so a long history stays easy to browse.
const PAGE_SIZE = 3
const page = ref(1)
const totalPages = computed(() => Math.max(1, Math.ceil(banners.value.length / PAGE_SIZE)))
const pagedBanners = computed(() =>
  banners.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE),
)
function goPage(next: number): void {
  page.value = Math.min(totalPages.value, Math.max(1, next))
}

// Which banner the form is open for: '' when closed, 'new' for a new
// one, or a banner's id when editing it.
const editingId = ref('')
const form = ref({ title: '', message: '' })

const date = (value: string): string => new Date(value).toLocaleDateString('en-GB')

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    banners.value = await feathers.service('banners').find()
    if (page.value > totalPages.value) page.value = totalPages.value
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load the banners.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

function openNew(): void {
  error.value = ''
  message.value = ''
  editingId.value = 'new'
  form.value = { title: '', message: '' }
}

function openEdit(banner: Banner): void {
  error.value = ''
  message.value = ''
  editingId.value = banner._id
  form.value = { title: banner.title, message: banner.message }
}

function closeForm(): void {
  editingId.value = ''
  form.value = { title: '', message: '' }
}

async function save(): Promise<void> {
  error.value = ''
  message.value = ''
  if (!form.value.title.trim() && !form.value.message.trim()) {
    error.value = 'Add a title or a message for the banner.'
    return
  }
  saving.value = true
  try {
    if (editingId.value === 'new') {
      await feathers.service('banners').create({
        title: form.value.title,
        message: form.value.message,
        enabled: false,
      })
      message.value = 'Banner added. Use the switch to show it on the home page.'
    } else {
      await feathers.service('banners').patch(editingId.value, {
        title: form.value.title,
        message: form.value.message,
      })
      message.value = 'Banner saved.'
    }
    closeForm()
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not save the banner.'
  } finally {
    saving.value = false
  }
}

async function toggle(banner: Banner): Promise<void> {
  if (busyId.value) return
  const want = !banner.enabled
  busyId.value = banner._id
  error.value = ''
  message.value = ''
  try {
    await feathers.service('banners').patch(banner._id, { enabled: want })
    message.value = want
      ? 'This banner is now shown on the home page.'
      : 'This banner is now hidden from the home page.'
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not switch the banner.'
  } finally {
    busyId.value = ''
  }
}

async function remove(banner: Banner): Promise<void> {
  if (busyId.value) return
  busyId.value = banner._id
  error.value = ''
  message.value = ''
  try {
    await feathers.service('banners').remove(banner._id)
    message.value = 'Banner removed.'
    if (editingId.value === banner._id) closeForm()
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not remove the banner.'
  } finally {
    busyId.value = ''
  }
}
</script>

<template>
  <section>
    <div class="toolbar">
      <h2>Banners</h2>
      <span class="role-note" v-if="auth.isSuperAdmin">Super Admin</span>
      <button class="primary add" v-if="editingId !== 'new'" @click="openNew">+ New banner</button>
    </div>

    <p class="error" v-if="error">{{ error }}</p>
    <p class="message" v-if="message">{{ message }}</p>
    <p class="hint">Only one banner can be turned on at a time. Switching one on switches the others off.</p>

    <!-- New / edit form -->
    <div class="card form-card" v-if="editingId">
      <h3>{{ editingId === 'new' ? 'New banner' : 'Edit banner' }}</h3>
      <label for="banner-title">Title</label>
      <input id="banner-title" v-model="form.title" type="text" maxlength="200" placeholder="Banner heading" />

      <label for="banner-message">Message</label>
      <textarea
        id="banner-message"
        v-model="form.message"
        rows="5"
        maxlength="2000"
        placeholder="Write the banner message…"
      ></textarea>

      <div class="actions">
        <button class="primary" :disabled="saving" @click="save">
          {{ saving ? 'Saving...' : 'Save' }}
        </button>
        <button class="secondary" :disabled="saving" @click="closeForm">Cancel</button>
      </div>
    </div>

    <p class="hint" v-if="loading">Loading the banners...</p>
    <p class="hint" v-else-if="!banners.length && !editingId">No banners yet. Add one with "New banner".</p>

    <!-- Banner history rows -->
    <div class="list" v-if="!loading && banners.length">
      <div class="row" v-for="b in pagedBanners" :key="b._id" :class="{ on: b.enabled }">
        <div class="row-main">
          <div class="row-title">
            <strong>{{ b.title || 'Untitled banner' }}</strong>
            <span class="status" v-if="b.enabled">Showing on home page</span>
            <span class="status off" v-else>Off</span>
          </div>
          <p class="row-message">{{ b.message }}</p>
          <span class="sub">Created {{ date(b.createdAt) }}</span>
        </div>
        <div class="row-actions">
          <label class="switch" :class="{ on: b.enabled }">
            <input
              type="checkbox"
              :checked="b.enabled"
              role="switch"
              :aria-checked="b.enabled"
              :aria-label="`Show ${b.title || 'banner'} on the home page`"
              :disabled="busyId === b._id"
              @change="toggle(b)"
            />
            <span class="slider" aria-hidden="true"></span>
          </label>
          <button class="secondary" :disabled="busyId === b._id" @click="openEdit(b)">Edit</button>
          <button class="danger" :disabled="busyId === b._id" @click="remove(b)">Delete</button>
        </div>
      </div>
      <nav class="pager" v-if="totalPages > 1" aria-label="Banner pages">
        <button class="secondary" :disabled="page === 1" @click="goPage(page - 1)">← Previous</button>
        <span>Page {{ page }} of {{ totalPages }}</span>
        <button class="secondary" :disabled="page === totalPages" @click="goPage(page + 1)">Next →</button>
      </nav>
    </div>
  </section>
</template>

<style scoped>
.toolbar { display: flex; align-items: center; gap: 0.8rem; margin-bottom: 1rem; }
.toolbar h2 { margin: 0; color: #2e7d32; }
.role-note { background: #e8f5e9; color: #2e7d32; font-size: 0.8rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; }
.add { margin-left: auto; }
.hint { color: #777; font-size: 0.85rem; }
.error { color: #c62828; font-size: 0.9rem; }
.message { color: #2e7d32; font-size: 0.9rem; }
.card { background: #fff; border-radius: 12px; padding: 1.5rem; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08); max-width: 620px; }
.form-card { margin-bottom: 1.2rem; }
.form-card h3 { margin: 0 0 0.4rem; color: #2e7d32; }
.sub { display: block; color: #888; font-size: 0.8rem; margin-top: 0.15rem; }
.list { display: flex; flex-direction: column; gap: 0.8rem; max-width: 760px; }
.pager { display: flex; align-items: center; justify-content: center; gap: 0.9rem; margin-top: 1rem; color: #555; font-size: 0.88rem; max-width: 760px; }
.row { display: flex; align-items: flex-start; justify-content: space-between; gap: 1rem; background: #fff; border: 1px solid #eef1ef; border-radius: 12px; padding: 1rem 1.2rem; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05); }
.row.on { border-color: #b9dfc5; border-left: 5px solid #1d7a3a; }
.row-main { min-width: 0; flex: 1; }
.row-title { display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
.row-title strong { color: #173d24; }
.status { background: #e8f5e9; color: #2e7d32; font-size: 0.72rem; font-weight: 700; padding: 0.15rem 0.5rem; border-radius: 999px; }
.status.off { background: #f1f3f2; color: #777; }
.row-message { margin: 0.35rem 0 0; color: #3c4c41; white-space: pre-line; word-break: break-word; }
.row-actions { display: flex; align-items: center; gap: 0.5rem; flex-shrink: 0; }
.switch { position: relative; display: inline-block; width: 48px; height: 26px; flex-shrink: 0; }
.switch input { opacity: 0; width: 0; height: 0; }
.slider { position: absolute; inset: 0; background: #cbd5cf; border-radius: 999px; transition: background 0.15s; cursor: pointer; }
.slider::before { content: ''; position: absolute; width: 20px; height: 20px; left: 3px; top: 3px; background: #fff; border-radius: 50%; transition: transform 0.15s; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2); }
.switch.on .slider { background: #2e7d32; }
.switch.on .slider::before { transform: translateX(22px); }
label { display: block; font-size: 0.85rem; font-weight: 600; margin: 0.8rem 0 0.3rem; }
input[type='text'], textarea { width: 100%; padding: 0.6rem; border: 1px solid #d0d0d0; border-radius: 6px; font: inherit; box-sizing: border-box; }
.actions { display: flex; gap: 0.6rem; margin-top: 1.2rem; }
button.primary { background: #2e7d32; color: #fff; border: none; border-radius: 6px; padding: 0.55rem 1.1rem; font-size: 0.9rem; cursor: pointer; }
button.secondary { background: #fff; color: #2e7d32; border: 1px solid #b9dfc5; border-radius: 6px; padding: 0.45rem 0.8rem; font-size: 0.85rem; cursor: pointer; }
button.danger { background: #fff; color: #c62828; border: 1px solid #f0c4c4; border-radius: 6px; padding: 0.45rem 0.8rem; font-size: 0.85rem; cursor: pointer; }
button:disabled { opacity: 0.6; cursor: not-allowed; }
@media (max-width: 640px) {
  .row { flex-direction: column; }
  .row-actions { width: 100%; justify-content: flex-end; }
}
</style>
