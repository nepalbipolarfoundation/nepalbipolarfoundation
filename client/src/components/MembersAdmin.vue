<!-- ============================================================
  MembersAdmin.vue — Member applications for a super admin.

  The table is a summary; clicking a row opens a modal with ALL
  of the member's details. In that modal a super admin either
  approves (when everything is OK) or rejects with feedback,
  which the member then sees on their profile. A decided request
  shows its decision in the modal and cannot change. The server
  enforces the same rule (members.service.ts).
============================================================ -->
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import feathers, { type Member } from '../feathers'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()

type Filter = 'all' | Member['status']
const filter = ref<Filter>('pending')
const members = ref<Member[]>([])
const loading = ref(true)
const error = ref('')
const message = ref('')
const busyId = ref<string | null>(null)

// The member whose details are open in the modal.
const selected = ref<Member | null>(null)
// Feedback for the applicant; required for a rejection, optional
// for an approval.
const note = ref('')

const shown = computed(() =>
  filter.value === 'all' ? members.value : members.value.filter((m) => m.status === filter.value),
)
const count = (status: Member['status']): number => members.value.filter((m) => m.status === status).length

async function load(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    members.value = await feathers.service('members').find()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not load member applications.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

function open(member: Member): void {
  selected.value = member
  note.value = ''
  error.value = ''
}

function close(): void {
  selected.value = null
  note.value = ''
}

async function decide(status: 'approved' | 'rejected'): Promise<void> {
  const member = selected.value
  if (!member || busyId.value) return
  if (status === 'rejected' && !note.value.trim()) {
    error.value = 'Tell the applicant why the request is rejected.'
    return
  }
  busyId.value = member.id
  error.value = ''
  try {
    await feathers.service('members').patch(member.id, {
      status,
      reviewNote: note.value.trim() || null,
    })
    message.value = status === 'approved' ? `${member.fullName} approved.` : `${member.fullName} rejected.`
    close()
    await load()
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Could not save the decision.'
  } finally {
    busyId.value = null
  }
}

const initials = (name: string): string => {
  const parts = (name || '').trim().split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?'
}

const dash = (value: string | null): string => value || '—'
const date = (value: string): string => new Date(value).toLocaleDateString()
</script>

<template>
  <section>
    <div class="toolbar">
      <h2>Member applications</h2>
      <span class="role-note" v-if="auth.isSuperAdmin">Super Admin</span>
    </div>

    <p class="error" v-if="error">{{ error }}</p>
    <p class="message" v-if="message">{{ message }}</p>
    <p class="hint" v-if="loading">Loading applications...</p>

    <template v-else>
      <nav class="tabs" aria-label="Application status">
        <button :class="{ active: filter === 'pending' }" @click="filter = 'pending'">
          Pending ({{ count('pending') }})
        </button>
        <button :class="{ active: filter === 'approved' }" @click="filter = 'approved'">
          Approved ({{ count('approved') }})
        </button>
        <button :class="{ active: filter === 'rejected' }" @click="filter = 'rejected'">
          Rejected ({{ count('rejected') }})
        </button>
        <button :class="{ active: filter === 'all' }" @click="filter = 'all'">All</button>
      </nav>

      <p class="hint">Click a row to see all the member's details.</p>

      <div class="table-wrap" v-if="shown.length">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Date of birth</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Address / District</th>
              <th>Type</th>
              <th>Emergency contact</th>
              <th>Applied</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="m in shown"
              :key="m.id"
              :class="{ decided: m.status !== 'pending' }"
              class="clickable"
              title="Click to see all details"
              @click="open(m)"
            >
              <td>
                <div class="name-cell">
                  <img v-if="m.avatar" :src="m.avatar" :alt="`${m.fullName} profile photo`" class="avatar-sm" />
                  <span v-else class="avatar-sm placeholder" aria-hidden="true">{{ initials(m.fullName) }}</span>
                  <div class="name-text">
                    <strong>{{ m.fullName }}</strong>
                    <span class="sub" v-if="m.gender">{{ m.gender }}</span>
                <span class="sub" v-if="m.reviewNote">“{{ m.reviewNote }}” — {{ m.reviewedBy }} on {{ date(m.reviewedAt!) }}</span>
                  </div>
                </div>
              </td>
              <td>{{ date(m.dateOfBirth) }}</td>
              <td>{{ m.phone }}</td>
              <td>{{ dash(m.email) }}</td>
              <td>{{ dash(m.address) }}<span class="sub" v-if="m.district">{{ m.district }}</span></td>
              <td>{{ m.membershipType }}</td>
              <td>{{ dash(m.emergencyName) }}<span class="sub" v-if="m.emergencyPhone">{{ m.emergencyPhone }}</span></td>
              <td>{{ date(m.joinedAt) }}</td>
              <td><span class="badge" :class="m.status">{{ m.status }}</span></td>
              <td class="view">View ›</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint" v-else>No {{ filter === 'all' ? '' : filter + ' ' }}applications yet.</p>
    </template>

    <!-- All of the member's details; approve here, or reject with feedback -->
    <div v-if="selected" class="overlay" @click.self="close">
      <div class="modal" role="dialog" aria-modal="true" :aria-label="`Details of ${selected.fullName}`">
        <div class="modal-head">
          <img v-if="selected.avatar" :src="selected.avatar" :alt="`${selected.fullName} profile photo`" class="photo" />
          <span v-else class="photo placeholder" aria-hidden="true">{{ initials(selected.fullName) }}</span>
          <h3>{{ selected.fullName }}</h3>
          <span class="badge" :class="selected.status">{{ selected.status }}</span>
        </div>

        <dl class="details">
          <div><dt>Full name</dt><dd>{{ selected.fullName }}</dd></div>
          <div><dt>Email</dt><dd>{{ dash(selected.email) }}</dd></div>
          <div><dt>Phone</dt><dd>{{ selected.phone }}</dd></div>
          <div><dt>Date of birth</dt><dd>{{ date(selected.dateOfBirth) }}</dd></div>
          <div><dt>Gender</dt><dd>{{ dash(selected.gender) }}</dd></div>
          <div><dt>Address</dt><dd>{{ dash(selected.address) }}</dd></div>
          <div><dt>District</dt><dd>{{ dash(selected.district) }}</dd></div>
          <div><dt>Membership type</dt><dd>{{ selected.membershipType }}</dd></div>
          <div><dt>Emergency contact</dt><dd>{{ dash(selected.emergencyName) }}<span class="sub" v-if="selected.emergencyPhone">{{ selected.emergencyPhone }}</span></dd></div>
          <div><dt>Applied</dt><dd>{{ date(selected.joinedAt) }}</dd></div>
          <div><dt>Consent given</dt><dd>{{ date(selected.consentAt) }}</dd></div>
          <template v-if="selected.status !== 'pending'">
            <div><dt>Decided by</dt><dd>{{ dash(selected.reviewedBy) }}<span class="sub" v-if="selected.reviewedAt">{{ date(selected.reviewedAt) }}</span></dd></div>
            <div v-if="selected.reviewNote"><dt>Feedback given</dt><dd>“{{ selected.reviewNote }}”</dd></div>
          </template>
        </dl>

        <template v-if="selected.status === 'pending'">
          <p class="sub">If all the details are OK, approve this request. Otherwise reject it and tell the member what to fix.</p>
          <label for="review-note">Feedback for the applicant (required to reject)</label>
          <textarea
            id="review-note"
            v-model.trim="note"
            rows="3"
            maxlength="500"
            placeholder="Why is this request rejected? (optional when approving)"
          />
          <p class="error" v-if="error">{{ error }}</p>
          <div class="modal-actions">
            <button type="button" class="ghost" @click="close">Close</button>
            <button
              type="button"
              class="danger"
              :disabled="busyId === selected.id || !note"
              @click="decide('rejected')"
            >
              {{ busyId === selected.id ? 'Saving...' : 'Reject' }}
            </button>
            <button
              type="button"
              class="primary"
              :disabled="busyId === selected.id"
              @click="decide('approved')"
            >
              {{ busyId === selected.id ? 'Saving...' : 'Approve' }}
            </button>
          </div>
        </template>
        <template v-else>
          <p class="sub">This request has already been decided and cannot be changed.</p>
          <div class="modal-actions">
            <button type="button" class="ghost" @click="close">Close</button>
          </div>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.toolbar { display: flex; align-items: center; gap: 0.8rem; margin-bottom: 1rem; }
.toolbar h2 { margin: 0; color: #2e7d32; }
.role-note { background: #e8f5e9; color: #2e7d32; font-size: 0.8rem; font-weight: 700; padding: 0.2rem 0.6rem; border-radius: 999px; }
.tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1rem; }
.tabs button { padding: 0.45rem 0.9rem; border: 1px solid #cfe3d2; border-radius: 999px; background: #fff; color: #2e7d32; font-size: 0.9rem; cursor: pointer; }
.tabs button.active { background: #2e7d32; color: #fff; border-color: #2e7d32; }
.hint { color: #777; }
.error { color: #c62828; font-size: 0.9rem; }
.message { color: #2e7d32; font-size: 0.9rem; }
.table-wrap { background: #fff; border-radius: 12px; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08); overflow-x: auto; }
table { width: 100%; border-collapse: collapse; min-width: 980px; }
th, td { padding: 0.7rem 0.9rem; text-align: left; border-bottom: 1px solid #eef1ef; font-size: 0.9rem; vertical-align: top; }
th { background: #f3f6f4; color: #4a554f; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; }
tbody tr:last-child td { border-bottom: none; }
tbody tr.decided td { color: #666; }
tbody tr.clickable { cursor: pointer; }
tbody tr.clickable:hover td { background: #f6faf6; }
.view { color: #2e7d32; font-weight: 600; white-space: nowrap; }
.sub { display: block; color: #888; font-size: 0.8rem; margin-top: 0.15rem; }
.name-cell { display: flex; align-items: center; gap: 0.6rem; }
.name-text { min-width: 0; }
.avatar-sm { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
.avatar-sm.placeholder { display: inline-flex; align-items: center; justify-content: center; background: #2e7d32; color: #fff; font-size: 0.8rem; font-weight: 700; }
.badge { padding: 0.15rem 0.55rem; border-radius: 999px; font-size: 0.78rem; font-weight: 700; text-transform: capitalize; }
.badge.pending { background: #fff3e0; color: #e65100; }
.badge.approved { background: #e8f5e9; color: #2e7d32; }
.badge.rejected { background: #fdecea; color: #c62828; }
.overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.4); display: flex; align-items: center; justify-content: center; padding: 1rem; z-index: 10; overflow-y: auto; }
.modal { background: #fff; border-radius: 12px; padding: 1.5rem; width: 100%; max-width: 520px; max-height: calc(100vh - 2rem); overflow-y: auto; box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2); }
.modal-head { display: flex; align-items: center; gap: 0.8rem; margin-bottom: 1rem; }
.modal-head h3 { margin: 0; }
.photo { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
.photo.placeholder { display: inline-flex; align-items: center; justify-content: center; background: #2e7d32; color: #fff; font-size: 1.3rem; font-weight: 700; }
.details { margin: 0 0 1rem; display: grid; grid-template-columns: 1fr 1fr; gap: 0.7rem 1.5rem; }
.details dt { font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.04em; color: #888; }
.details dd { margin: 0.15rem 0 0; font-size: 0.95rem; overflow-wrap: anywhere; }
.modal label { display: block; font-size: 0.85rem; font-weight: 600; margin: 0.8rem 0 0.3rem; }
.modal textarea { width: 100%; padding: 0.6rem; border: 1px solid #d0d0d0; border-radius: 6px; font: inherit; box-sizing: border-box; }
.modal-actions { display: flex; justify-content: flex-end; gap: 0.6rem; margin-top: 1.2rem; }
button.primary { background: #2e7d32; color: #fff; border: none; border-radius: 6px; padding: 0.55rem 1rem; font-size: 0.9rem; cursor: pointer; }
button.danger { background: #c62828; color: #fff; border: none; border-radius: 6px; padding: 0.55rem 1rem; font-size: 0.9rem; cursor: pointer; }
button.ghost { background: #eef1ef; color: #333; border: none; border-radius: 6px; padding: 0.55rem 1rem; font-size: 0.9rem; cursor: pointer; }
button.primary:disabled, button.danger:disabled { opacity: 0.6; cursor: not-allowed; }
</style>
