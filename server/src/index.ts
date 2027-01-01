// ============================================================
// index.ts — The entry point of the server.
//
// What happens here, step by step:
//   1. Import the configured Feathers app (created in app.ts).
//   2. Create the Turso tables if they are not there yet.
//   3. Start the HTTP server on $PORT, or config/default.json locally.
//
// Note: we run TypeScript directly with `tsx` (no build step).
// ============================================================

import { app } from './app.js'
import { createTable, type Table } from './turso-service.js'
import { usersTable } from './services/users/users.model.js'
import { userDetailsTable } from './services/user-details/user-details.model.js'
import { ensureMembersTable } from './services/members/members.service.js'
import { signInLinksTable } from './services/sign-in/sign-in-links.model.js'
import { postsTable } from './services/posts/posts.model.js'
import { ensurePostsTable } from './services/posts/posts.service.js'
import { bannersTable } from './services/banners/banners.model.js'

// The port: $PORT when the host provides one (Render does), else
// config/default.json (value: 3030 for local dev and Docker).
const port: number = Number(process.env.PORT) || app.get('port')

// Start everything. async/await makes the code read top to bottom.
async function start(): Promise<void> {
  try {
    // The tables in Turso (db_url and db_token in .env), created once if absent.
    const tables: Table[] = [usersTable, userDetailsTable, signInLinksTable, postsTable, bannersTable]
    for (const table of tables) await createTable(table)
    await ensurePostsTable()
    await ensureMembersTable()
    console.log('Turso connected: users, user_details, sign_in_links and members tables ready')

    // app.listen() starts the HTTP server and wires up all Feathers
    // services/REST routes. It returns the app (not the http server),
    // so we log readiness here instead of listening for an event.
    app.listen(port)
    console.log(`API running at http://localhost:${port}`)
  } catch (error) {
    // If Turso is unreachable, tell the user clearly and stop.
    console.error('Failed to start server:', error instanceof Error ? error.message : error)
    process.exit(1)
  }
}

start()
