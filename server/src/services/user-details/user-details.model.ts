// ============================================================
// user-details.model.ts — The user_details table in Turso.
//
// One row per user. userId is the _id of a user in the users
// table; UNIQUE guarantees a user has a single details row.
// ============================================================

import type { Table } from '../../turso-service.js'

export const userDetailsTable: Table = {
  name: 'user_details',
  sql: `CREATE TABLE IF NOT EXISTS user_details (
    _id TEXT PRIMARY KEY,
    userId TEXT NOT NULL UNIQUE,
    age INTEGER,
    city TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )`,
  fields: ['_id', 'userId', 'age', 'city', 'createdAt', 'updatedAt'],
  defaults: { age: null, city: null },
}
