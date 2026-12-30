// ============================================================
// turso.ts — The connection to Turso, the hosted SQLite database.
//
// The address and token come from the repository's .env file
// (db_url and db_token). Node loads that file into process.env;
// a variable that is already set in the environment wins.
// ============================================================

import { createClient, type Client } from '@libsql/client'
import './env.js'

let client: Client | undefined

export function turso(): Client {
  if (!client) {
    const url = process.env.db_url
    if (!url) throw new Error('db_url is not set: Turso needs it in .env')
    client = createClient({ url, authToken: process.env.db_token })
  }
  return client
}
