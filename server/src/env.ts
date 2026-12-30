// ============================================================
// env.ts — Loads the repository's .env file into process.env.
//
// Turso (db_url, db_token), the mail server (SMTP_*) and the
// address of the client (PUBLIC_APP_URL) are read from there. A
// variable that is already set in the environment wins, so Docker
// and the test runs can override the file.
// ============================================================

import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

try {
  process.loadEnvFile(path.join(__dirname, '..', '..', '.env'))
} catch {
  // No .env file: the variables must come from the environment.
}
