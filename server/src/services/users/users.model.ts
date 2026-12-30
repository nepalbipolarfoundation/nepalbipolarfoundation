// ============================================================
// users.model.ts — The users table in Turso.
//
// The table is created at startup (createTable), and the
// service in turso-service.ts reads and writes it. Email is the
// login name: it is stored lower-case and trimmed, and UNIQUE, so
// the database refuses a second account with the same address.
// ============================================================

import type { Table, Row } from '../../turso-service.js'

export const usersTable: Table = {
  name: 'users',
  sql: `CREATE TABLE IF NOT EXISTS users (
    _id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    avatar TEXT,
    roles TEXT NOT NULL DEFAULT '[]',
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )`,
  fields: ['_id', 'name', 'email', 'password', 'avatar', 'roles', 'createdAt', 'updatedAt'],
  json: ['roles'],
  defaults: { avatar: null, roles: [] },
  normalise: (data: Row): Row => {
    const out: Row = { ...data }
    if (typeof out.name === 'string') out.name = out.name.trim()
    if (typeof out.email === 'string') out.email = out.email.trim().toLowerCase()
    return out
  },
}
