// ============================================================
// user-details.types.ts — The TypeScript shape of a user-details
// document. Mirrors the table in user-details.model.ts.
//
// There is exactly one row per user: `userId` links back to the
// user in the "users" table, and the profile details (age,
// city) live here instead of on the user document itself.
// ============================================================

export interface UserDetails {
  _id: string
  userId: string
  age: number | null
  city: string | null
  createdAt: string
  updatedAt: string
}
