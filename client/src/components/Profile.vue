<!-- ============================================================
  Profile.vue — The member's own profile: their membership details.

  A member completes these details here and submits them for
  approval. A super admin approves, or rejects with feedback —
  the feedback shows here, and editing + saving sends the updated
  details back to the super admin (status returns to pending).
  The photo and account name are ordinary profile settings and
  save without approval.

  The member record comes from GET /members (the server returns
  only the caller's own record to a non-super-admin) and is saved
  with POST /members (first time) or PATCH /members/:id.
============================================================ -->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import feathers, { SERVER_URL, type Member, type User } from '../feathers'
import { useAuthStore } from '../stores/auth'

// The store holds the logged-in user; read it from there.
const auth = useAuthStore()
const user = computed(() => auth.user!)

// ---- The member application (null until first submitted) ----
const member = ref<Member | null>(null)
const loading = ref(true)
const loadError = ref('')

// ---- Membership details form ----
const fullName = ref(user.value.name)
const dateOfBirth = ref('')
const gender = ref('')
const phone = ref('')
const address = ref('')
const district = ref('')
const membershipType = ref(auth.isSuperAdmin ? 'Super Admin' : 'General')
const emergencyName = ref('')
const emergencyPhone = ref('')
const consent = ref(false)

const avatarFile = ref<File | null>(null)
const preview = ref(user.value.avatar) // current photo (or null)
const saving = ref(false)
const message = ref('')
const error = ref('')

const capitaliseMembership = (value: string): string => {
  const trimmed = value.trim()
  return trimmed ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1) : 'General'
}

// Show the user's initials when no photo was uploaded.
const initials = computed((): string => {
  const parts = (fullName.value || user.value.name || '').trim().split(/\s+/)
  const first = parts[0]?.[0] || ''
  const last = parts[1]?.[0] || ''
  return (first + last).toUpperCase() || '?'
})

async function loadMember(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const all = await feathers.service('members').find()
    // A super admin gets every member from the API, so pick the row
    // that belongs to their own account instead of the first one.
    const email = (user.value.email || '').trim().toLowerCase()
    const own = all.filter(
      (m) => m.userId === user.value._id || (!!email && (m.email || '').toLowerCase() === email),
    )
    member.value = own[0] ?? null
    if (member.value) {
      fullName.value = member.value.fullName
      dateOfBirth.value = member.value.dateOfBirth
      gender.value = member.value.gender ?? ''
      phone.value = member.value.phone
      address.value = member.value.address ?? ''
      district.value = member.value.district ?? ''
      membershipType.value = auth.isSuperAdmin ? 'Super Admin' : capitaliseMembership(member.value.membershipType)
      emergencyName.value = member.value.emergencyName ?? ''
      emergencyPhone.value = member.value.emergencyPhone ?? ''
      consent.value = true
    }
  } catch (e) {
    loadError.value = e instanceof Error ? e.message : 'Could not load your member details.'
  } finally {
    loading.value = false
  }
}

onMounted(loadMember)

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  avatarFile.value = input.files?.[0] ?? null
  // Show a live preview of the new photo before saving.
  preview.value = avatarFile.value
    ? URL.createObjectURL(avatarFile.value)
    : user.value.avatar
}

// Upload a new photo and return its public URL.
async function uploadImage(): Promise<string> {
  const form = new FormData()
  form.append('image', avatarFile.value as Blob)

  const res = await fetch(`${SERVER_URL}/upload`, {
    method: 'POST',
    body: form,
  })
  const data = (await res.json()) as { url: string; error?: string }
  if (!res.ok) throw new Error(data.error || 'Image upload failed')
  return data.url
}

const buttonLabel = computed((): string => {
  if (saving.value) return 'Saving...'
  if (!member.value) return 'Submit for approval'
  return 'Save'
})

async function save(): Promise<void> {
  saving.value = true
  message.value = ''
  error.value = ''
  try {
    if (!fullName.value.trim()) throw new Error('Full name is required.')
    if (!dateOfBirth.value) throw new Error('Enter your date of birth.')
    if (!phone.value.trim()) throw new Error('Phone number is required.')
    if (!member.value && !auth.isSuperAdmin && !consent.value) throw new Error('Agree to the data policy to submit.')

    const details = {
      fullName: fullName.value.trim(),
      dateOfBirth: dateOfBirth.value,
      gender: gender.value || undefined,
      phone: phone.value.trim(),
      email: user.value.email,
      address: address.value.trim() || undefined,
      district: district.value.trim() || undefined,
      membershipType: auth.isSuperAdmin ? 'Super Admin' : capitaliseMembership(membershipType.value),
      emergencyName: emergencyName.value.trim() || undefined,
      emergencyPhone: emergencyPhone.value.trim() || undefined,
      consent: true,
    }

    // Membership details: create the application the first time,
    // after that patch it — a decided profile goes back to pending
    // for the super admin to approve again.
    // A super admin's own profile is saved as is, never sent for approval.
    const payload = auth.isSuperAdmin ? details : { ...details, resubmit: true }
    member.value = member.value
      ? await feathers.service('members').patch(member.value.id, payload)
      : await feathers.service('members').create(details)

    // Photo and account name are ordinary profile settings.
    const updates: Partial<Pick<User, 'name' | 'avatar'>> = {}
    if (details.fullName !== user.value.name) updates.name = details.fullName
    if (avatarFile.value) {
      updates.avatar = await uploadImage()
      preview.value = updates.avatar // show the uploaded photo
      avatarFile.value = null
    }
    if (Object.keys(updates).length > 0) {
      const updated = await feathers.service('users').patch(user.value._id, updates)
      auth.updateUser(updated)
    }

    message.value = auth.isSuperAdmin
      ? 'Profile saved.'
      : member.value.status === 'pending'
        ? 'Saved. A super admin will review your details.'
        : 'Profile saved.'
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not save changes.'
  } finally {
    saving.value = false
  }
}

async function logout(): Promise<void> {
  await auth.logout() // store clears the user → App.vue shows the login screen
}
</script>

<template>
  <div class="card">
    <h2>My profile</h2>

    <!-- The current photo, or a placeholder if none was uploaded -->
    <img v-if="preview" :src="preview" alt="Profile photo" class="avatar" />
    <div v-else class="avatar placeholder">{{ initials }}</div>

    <label for="avatar">Change photo</label>
    <input id="avatar" type="file" accept="image/*" @change="onFileChange" />

    <p class="hint" v-if="loading">Loading your details...</p>
    <p class="error" v-else-if="loadError">{{ loadError }}</p>

    <template v-else>
      <!-- Approval status and the super admin's feedback -->
      <template v-if="!auth.isSuperAdmin">
      <div class="banner pending" v-if="member?.status === 'pending'">
        Waiting for a super admin to approve your details. You can keep editing until then.
      </div>
      <div class="banner rejected" v-else-if="member?.status === 'rejected'">
        <strong>A super admin asked for a change:</strong>
        {{ member.reviewNote || 'No feedback was given.' }}
        Edit your details below and submit again.
      </div>
      <div class="banner none" v-else>
        Complete your details and submit them — a super admin will approve them, or tell you what to fix.
      </div>
      </template>

      <label for="full-name">Full name *</label>
      <input id="full-name" v-model.trim="fullName" type="text" required />

      <!-- Email is the login address and cannot change here -->
      <label for="email">Email</label>
      <input id="email" :value="user.email" type="email" disabled />

      <label for="dob">Date of birth *</label>
      <input id="dob" v-model="dateOfBirth" type="date" required />

      <label for="gender">Gender</label>
      <select id="gender" v-model="gender">
        <option value="">Select…</option>
        <option>Female</option>
        <option>Male</option>
        <option>Other</option>
        <option>Prefer not to say</option>
      </select>

      <label for="phone">Phone *</label>
      <input id="phone" v-model.trim="phone" type="tel" required />

      <label for="address">Address</label>
      <input id="address" v-model.trim="address" type="text" />

      <label for="district">District</label>
      <input id="district" v-model.trim="district" type="text" />

      <label for="membership-type">Membership type</label>
      <input id="membership-type" v-model="membershipType" type="text" readonly aria-readonly="true" />

      <label for="emergency-name">Emergency contact name</label>
      <input id="emergency-name" v-model.trim="emergencyName" type="text" />

      <label for="emergency-phone">Emergency contact phone</label>
      <input id="emergency-phone" v-model.trim="emergencyPhone" type="tel" />

      <label class="consent" v-if="!member && !auth.isSuperAdmin">
        <input type="checkbox" v-model="consent" />
        I agree to the foundation holding these details for my membership.
      </label>
    </template>

    <p class="error" v-if="error">{{ error }}</p>
    <p class="message" v-if="message">{{ message }}</p>

    <button @click="save" :disabled="saving || loading">
      {{ buttonLabel }}
    </button>
    <button class="logout" @click="logout">Log out</button>
  </div>
</template>

<style scoped>
.card {
  background: #fff;
  border-radius: 12px;
  padding: 1.5rem;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
  text-align: left;
  max-width: 560px;
}
h2 { margin-top: 0; }
.avatar {
  width: 100px;
  height: 100px;
  object-fit: cover;
  border-radius: 50%;
  margin: 0 auto 1rem;
  display: block;
}
.placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #2e7d32;
  color: #fff;
  font-size: 2rem;
  font-weight: 700;
}
label {
  display: block;
  font-size: 0.85rem;
  font-weight: 600;
  margin: 0.8rem 0 0.3rem;
}
label.consent { font-weight: 400; display: flex; gap: 0.5rem; align-items: flex-start; margin-top: 1rem; }
label.consent input { width: auto; margin-top: 0.2rem; }
input, select {
  width: 100%;
  padding: 0.6rem;
  border: 1px solid #d0d0d0;
  border-radius: 6px;
  box-sizing: border-box;
  font: inherit;
}
input:disabled,
input[readonly] { background: #f2f2f2; color: #444; cursor: default; }
.banner { border-radius: 8px; padding: 0.8rem 1rem; font-size: 0.9rem; margin-top: 1rem; }
.banner.none { background: #f3f6f4; color: #4a554f; }
.banner.pending { background: #fff3e0; color: #e65100; }
.banner.approved { background: #e8f5e9; color: #2e7d32; }
.banner.rejected { background: #fdecea; color: #c62828; }
.hint { color: #777; font-size: 0.85rem; margin-top: 1rem; }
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
button.logout { background: #c62828; }
button:disabled { opacity: 0.6; cursor: not-allowed; }
.error { color: #c62828; font-size: 0.9rem; min-height: 1.2em; }
.message { color: #2e7d32; font-size: 0.9rem; min-height: 1.2em; }
</style>
