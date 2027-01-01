<!-- ============================================================
  BannerAdmin.vue — Edit the home page banner (super admin).

  One editable banner, shown on the home page under the member
  count in the welcome section. The switch turns it on or off;
  saving updates its title and message.
============================================================ -->
<script setup lang="ts">
import { onMounted, ref } from 'vue'
import feathers from '../feathers'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()

const loading = ref(true)
const saving = ref(false)
const toggling = ref(false)
const error = ref('')
const message = ref('')

const form = ref({ title: '', message: '', enabled: false })

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const rows = await feathers.service('banners').find()
    const banner = rows[0]
    if (banner) {
      form.value = { title: banner.title, message: banner.message, enabled: banner.enabled }
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load the banner.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

async function toggleEnabled(): Promise<void> {
  if (toggling.value) return
  const want = form.value.enabled
  toggling.value = true
  error.value = ''
  message.value = ''
  try {
    const saved = await feathers.service('banners').patch('home', { enabled: want })
    form.value.enabled = saved.enabled
    message.value = saved.enabled ? 'Banner is now shown on the home page.' : 'Banner is now hidden from the home page.'
  } catch (e) {
    form.value.enabled = !want
    error.value = e instanceof Error ? e.message : 'Could not switch the banner.'
  } finally {
    toggling.value = false
  }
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
    const saved = await feathers.service('banners').patch('home', {
      title: form.value.title,
      message: form.value.message,
      enabled: form.value.enabled,
    })
    form.value = { title: saved.title, message: saved.message, enabled: saved.enabled }
    message.value = 'Banner saved.'
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not save the banner.'
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section>
    <div class="toolbar">
      <h2>Banner</h2>
      <span class="role-note" v-if="auth.isSuperAdmin">Super Admin</span>
    </div>

    <p class="error" v-if="error">{{ error }}</p>
    <p class="message" v-if="message">{{ message }}</p>
    <p class="hint" v-if="loading">Loading the banner...</p>

    <div class="card" v-else>
      <div class="switch-row">
        <div>
          <strong>Show banner on the home page</strong>
          <span class="sub">Turn this off to hide the banner without deleting its text.</span>
        </div>
        <label class="switch" :class="{ on: form.enabled }">
          <input
            type="checkbox"
            v-model="form.enabled"
            role="switch"
            :aria-checked="form.enabled"
            aria-label="Show banner on the home page"
            :disabled="toggling"
            @change="toggleEnabled"
          />
          <span class="slider" aria-hidden="true"></span>
        </label>
      </div>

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

      <div class="preview" v-if="form.title || form.message">
        <span class="sub">Preview</span>
        <div class="home-banner">
          <strong v-if="form.title">{{ form.title }}</strong>
          <p v-if="form.message">{{ form.message }}</p>
        </div>
      </div>

      <button class="primary" :disabled="saving" @click="save">
        {{ saving ? 'Saving...' : 'Save' }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.toolbar { display: flex; align-items: center; gap: 0.8rem; margin-bottom: 1rem; }
.toolbar h2 { margin: 0; color: #2e7d32; }
.role-note { background: #e8f5e9; color: #2e7d32; font-size: 0.8rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; }
.hint { color: #777; }
.error { color: #c62828; font-size: 0.9rem; }
.message { color: #2e7d32; font-size: 0.9rem; }
.card { background: #fff; border-radius: 12px; padding: 1.5rem; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08); max-width: 620px; }
.switch-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding-bottom: 1rem; margin-bottom: 1rem; border-bottom: 1px solid #eef1ef; }
.sub { display: block; color: #888; font-size: 0.8rem; margin-top: 0.15rem; }
.switch { position: relative; display: inline-block; width: 48px; height: 26px; flex-shrink: 0; }
.switch input { opacity: 0; width: 0; height: 0; }
.slider { position: absolute; inset: 0; background: #cbd5cf; border-radius: 999px; transition: background 0.15s; cursor: pointer; }
.slider::before { content: ''; position: absolute; width: 20px; height: 20px; left: 3px; top: 3px; background: #fff; border-radius: 50%; transition: transform 0.15s; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2); }
.switch.on .slider { background: #2e7d32; }
.switch.on .slider::before { transform: translateX(22px); }
label { display: block; font-size: 0.85rem; font-weight: 600; margin: 0.8rem 0 0.3rem; }
input[type='text'], textarea { width: 100%; padding: 0.6rem; border: 1px solid #d0d0d0; border-radius: 6px; font: inherit; box-sizing: border-box; }
.preview { margin-top: 1rem; }
.home-banner { margin-top: 0.4rem; padding: 1rem 1.2rem; border-radius: 12px; background: #fff; border: 1px solid #dcebe0; border-left: 6px solid #1d7a3a; box-shadow: 0 4px 14px rgba(23, 61, 36, 0.06); }
.home-banner strong { display: block; color: #173d24; font-size: 1.05rem; }
.home-banner p { margin: 0.35rem 0 0; color: #3c4c41; white-space: pre-line; }
button.primary { margin-top: 1.2rem; background: #2e7d32; color: #fff; border: none; border-radius: 6px; padding: 0.55rem 1.1rem; font-size: 0.9rem; cursor: pointer; }
button.primary:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
