// ============================================================
// sign-in-links.model.ts — The sign_in_links table in Turso.
//
// One row per link sent. The token itself is never stored: only its
// SHA-256 hash, so a copy of the table cannot sign anybody in. A row
// is used once (usedAt) and expires (expiresAt).
// ============================================================

import type { Table } from '../../turso-service.js'

export const signInLinksTable: Table = {
  name: 'sign_in_links',
  sql: `CREATE TABLE IF NOT EXISTS sign_in_links (
    _id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    name TEXT,
    tokenHash TEXT NOT NULL UNIQUE,
    expiresAt TEXT NOT NULL,
    usedAt TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )`,
  fields: ['_id', 'email', 'name', 'tokenHash', 'expiresAt', 'usedAt', 'createdAt', 'updatedAt'],
}
