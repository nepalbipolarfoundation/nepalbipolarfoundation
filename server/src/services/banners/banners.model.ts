// ============================================================
// banners.model.ts — The banners table in Turso.
//
// Each row is one banner kept in history. Super admins edit its
// title and message, delete it, and switch whether it shows on the
// home page under the member count (at most one row is enabled).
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
