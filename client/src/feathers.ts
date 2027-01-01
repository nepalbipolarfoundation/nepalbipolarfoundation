// ============================================================
// feathers.ts — One small file that creates the Feathers client.
// Every component imports `app` from here and calls services:
//
//   feathers.authenticate({ strategy: 'local', email, password })
//   feathers.service('users').create({ name, email, password })
//   feathers.service('users').patch(id, { avatar })
//
// The Feathers client is a mirror of the server: the SAME app object
// we use on the server works in the browser too.
// ============================================================

import { feathers } from '@feathersjs/feathers'
import restClient from '@feathersjs/rest-client'
import authenticationClient from '@feathersjs/authentication-client'

// The TypeScript shape of a user returned by the API.
export interface User {
  _id: string
  name: string
  email: string
  avatar: string | null
  age: number | null
  city: string | null
  roles: string[]
  createdAt: string
  updatedAt: string
}

// A club member application. New applications are 'pending'; only a
// super admin can approve or reject them.
export interface Member {
  id: string
  fullName: string
  dateOfBirth: string
  gender: string | null
  phone: string
  email: string | null
  address: string | null
  district: string | null
  membershipType: string
  emergencyName: string | null
  emergencyPhone: string | null
  joinedAt: string
  consentAt: string
  status: 'pending' | 'approved' | 'rejected'
  reviewedAt: string | null
  reviewedBy: string | null
  reviewNote: string | null
  userId: string | null
  avatar: string | null
}

// A news post written by the super admin, shown on the home page.
export interface Post {
  _id: string
  title: string
  body: string
  authorName: string | null
  authorEmail: string | null
  showOnHome: boolean
  createdAt: string
  updatedAt: string
}

// The editable banner shown on the home page under the member count.
export interface Banner {
  _id: string
  title: string
  message: string
  enabled: boolean
  createdAt: string
  updatedAt: string
}

// Which services exist, and their typed methods. This is what makes
// `feathers.service('users').create(...)` fully type-checked.
export interface ServiceTypes {
  users: {
    find(): Promise<User[]>
    create(data: { name: string; email: string; password: string; avatar?: string | null; age?: number | null; city?: string | null; roles?: string[] }): Promise<User>
    patch(id: string, data: Partial<Pick<User, 'name' | 'avatar' | 'age' | 'city' | 'roles'>>): Promise<User>
    remove(id: string): Promise<User>
  }
  members: {
    find(params?: { query?: { status?: Member['status'] } }): Promise<Member[]>
    create(data: {
      fullName: string; dateOfBirth: string; gender?: string; phone: string; email?: string
      address?: string; district?: string; membershipType?: string
      emergencyName?: string; emergencyPhone?: string; consent: boolean
    }): Promise<Member>
    // Super admin: { status, reviewNote }. Member editing their own
    // profile: the detail fields, optionally resubmit: true.
    patch(id: string, data: {
      status?: 'approved' | 'rejected'; reviewNote?: string | null; resubmit?: boolean
      fullName?: string; dateOfBirth?: string; gender?: string; phone?: string
      address?: string; district?: string; membershipType?: string
      emergencyName?: string; emergencyPhone?: string
    }): Promise<Member>
  }
  posts: {
    find(params?: { query?: { $limit?: number; $skip?: number; showOnHome?: 1 | 0 } }): Promise<{ data: Post[]; total: number; limit: number; skip: number }>
    get(id: string): Promise<Post>
    create(data: { title: string; body: string; showOnHome?: boolean }): Promise<Post>
    patch(id: string, data: { title?: string; body?: string; showOnHome?: boolean }): Promise<Post>
    remove(id: string): Promise<Post>
  }
  banners: {
    find(): Promise<Banner[]>
    create(data: { title: string; message: string; enabled?: boolean }): Promise<Banner>
    patch(id: string, data: { title?: string; message?: string; enabled?: boolean }): Promise<Banner>
    remove(id: string): Promise<Banner>
  }
  'sign-in-links': {
    create(data: { email: string }): Promise<{ message: string }>
  }
  'sign-in-tokens': {
    create(data: { token: string }): Promise<{ accessToken: string; user: User }>
  }
  authentication: {
    create(data: Record<string, unknown>): Promise<unknown>
  }
}

// The address of the backend API (see server/config/default.json).
// In dev this is http://localhost:3030. When the built app is served
// BY the API server (e.g. the Docker image), VITE_SERVER_URL is set to
// empty so the SPA talks to the same origin it was served from.
export const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3030'

// Create the typed client app.
const app = feathers<ServiceTypes>()

// Tell it to use REST (fetch) and point it at our API.
// Note: fetch must be called as a method of `window`, otherwise the
// browser throws "Illegal invocation". Wrapping it in an arrow function
// preserves the correct `this` when the Feathers client calls it.
app.configure(restClient(SERVER_URL).fetch((url: string, init: RequestInit) => fetch(url, init)))

// Enable authentication. storage: the access token is saved in the
// browser's localStorage so the user stays logged in after refresh.
app.configure(authenticationClient({ storage: window.localStorage }))

export default app
