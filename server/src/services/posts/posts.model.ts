// ============================================================
// posts.model.ts — The posts table in Turso.
//
// Posts the super admin writes for the home page. Title and body
// are the content; authorName/authorEmail record who wrote it.
// ============================================================

import type { Table } from '../../turso-service.js'

export const postsTable: Table = {
  name: 'posts',
  sql: `CREATE TABLE IF NOT EXISTS posts (
    _id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    authorName TEXT,
    authorEmail TEXT,
    showOnHome INTEGER NOT NULL DEFAULT 1,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  )`,
  fields: ['_id', 'title', 'body', 'authorName', 'authorEmail', 'showOnHome', 'createdAt', 'updatedAt'],
  defaults: { authorName: null, authorEmail: null, showOnHome: 1 },
}
