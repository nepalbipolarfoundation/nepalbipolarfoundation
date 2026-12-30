// ============================================================
// stores/auth.ts — The Pinia store that owns the login state.
//
// The user lives here in ONE place, and every component can read it
// directly:
//
//   const auth = useAuthStore()
//   auth.user            → the logged-in user (or null)
//   auth.isAuthenticated → true/false
//   auth.requestSignInLink(email)        → emails a sign-in link to an existing account
//   auth.completeSignIn(token)           → trades the emailed token for a session
//   auth.logout()        → clears `user`
//   auth.restore()       → tries to restore a saved session on load
//
// Because the store is reactive, when `user` changes here, every
// component that reads it re-renders automatically.
// ============================================================

import { defineStore } from 'pinia'
import feathers, { type User } from '../feathers'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    // The currently logged-in user, or null when logged out.
    user: null as User | null,
    // Why the link in the email did not sign anybody in (shown on the login screen).
    linkError: '',
  }),

  getters: {
    // true when someone is logged in (handy for v-if in templates).
    isAuthenticated: (state): boolean => state.user !== null,
    // true when the current user has an admin role ('SUPER_ADMIN', 'ADMIN'
    // or the older 'admin').
    isAdmin: (state): boolean =>
      state.user?.roles.some((role) => role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'admin') ?? false,
    // true only for a super admin — the only role that may approve members.
    isSuperAdmin: (state): boolean => state.user?.roles.includes('SUPER_ADMIN') ?? false,
  },

  actions: {
    // Call once on app start. If a JWT is saved in localStorage,
    // validate it and restore the user; otherwise stay logged out.
    async restore(): Promise<void> {
      try {
        const result = await feathers.reAuthenticate()
        this.user = result.user as User
      } catch {
        this.user = null // no valid token → show the login screen
      }
    },

    // Email a sign-in link. An address with no account is registered
    // as a member account by the server first, then emailed the link.
    async requestSignInLink(email: string): Promise<string> {
      const result = await feathers.service('sign-in-links').create({ email })
      return result.message
    },

    // Open the link from the email: the server checks the token, and the
    // session is kept the same way a password login would keep it.
    async completeSignIn(token: string): Promise<void> {
      try {
        const result = await feathers.service('sign-in-tokens').create({ token })
        await feathers.authenticate({ strategy: 'jwt', accessToken: result.accessToken })
        this.user = result.user
        this.linkError = ''
      } catch (e) {
        this.linkError = e instanceof Error ? e.message : 'That link did not work. Ask for a new one.'
      }
    },

    // Log out: remove the token and clear the stored user.
    async logout(): Promise<void> {
      await feathers.logout()
      this.user = null
    },

    // Replace the stored user (e.g. after the profile is saved).
    updateUser(user: User): void {
      this.user = user
    },
  },
})
