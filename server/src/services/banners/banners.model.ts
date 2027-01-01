// ============================================================
// banners.model.ts — The banners table in Turso.
//
// One row (id "home") holds the editable banner shown on the home
// page in the spot under the member count. Super admins can edit
// its title and message and turn it on or off.
// ============================================================

import type { Table } from '../../turso-service.js'

export const bannersTable: Table = {
  name: 'banners',
  sql: `CREATE TABLE IF NOT EXISTS banners (
    _id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    enabled INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )`,
  fields: ['_id', 'title', 'message', 'enabled', 'createdAt', 'updatedAt'],
}
