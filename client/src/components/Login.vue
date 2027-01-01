<!-- ============================================================
  Login.vue — The sign-in form. No password: it emails a sign-in
  link to the address typed here. An address with no account yet is
  registered as a member account first, then emailed the same link.
  Opening that link (App.vue) signs the person in through the auth
  store; new members then complete their details on their profile.
============================================================ -->
<script setup lang="ts">
import { ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { text } from '../i18n'

const auth = useAuthStore()

const email = ref('')
const sent = ref('') // the server's "check your inbox" answer
const error = ref('')
const loading = ref(false)

async function submit(): Promise<void> {
  error.value = ''
  sent.value = ''
  loading.value = true
  try {
    sent.value = await auth.requestSignInLink(email.value.trim().toLowerCase())
  } catch (e) {
    error.value = e instanceof Error ? e.message : text.value.login.failed
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="card">
    <h2>{{ text.login.title }}</h2>

    <form @submit.prevent="submit">
      <label for="email">{{ text.login.email }}</label>
      <input id="email" v-model.trim="email" type="email" :placeholder="text.login.placeholder" required />

      <p class="error">{{ error || auth.linkError }}</p>
      <p v-if="sent" class="sent">{{ sent }}</p>

      <button type="submit" :disabled="loading">
        {{ loading ? text.login.sending : text.login.button }}
      </button>
    </form>
    <p class="hint">{{ text.login.hint }}</p>
  </div>
</template>

<style scoped>
.card {
  background: #fff;
  border-radius: 12px;
  padding: 1.5rem;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}
h2 { margin-top: 0; }
label {
  display: block;
  font-size: 0.85rem;
  font-weight: 600;
  margin: 0.8rem 0 0.3rem;
}
input {
  width: 100%;
  padding: 0.6rem;
  border: 1px solid #d0d0d0;
  border-radius: 6px;
}
button {
  width: 100%;
  margin-top: 0.8rem;
  padding: 0.65rem;
  border: none;
  border-radius: 6px;
  background: #2e7d32;
  color: #fff;
  font-size: 1rem;
  cursor: pointer;
}
button:disabled { opacity: 0.6; cursor: not-allowed; }
.error { color: #c62828; font-size: 0.85rem; min-height: 1.2em; margin: 0.5rem 0 0; }
.sent { color: #2e7d32; font-size: 0.9rem; margin: 0.5rem 0 0; }
.hint { color: #777; font-size: 0.85rem; text-align: center; margin: auto 0 0; padding-top: 0.8rem; }
</style>
