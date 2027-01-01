// ============================================================
// posts.service.ts — News posts for the home page, kept in Turso.
//
//   GET    /posts          public: newest first, paged
//                          (?$limit=&$skip=) → { data, total, limit, skip }
//   GET    /posts/:id      public
//   POST   /posts          SUPER_ADMIN only
//   PATCH  /posts/:id      SUPER_ADMIN only
//   DELETE /posts/:id      SUPER_ADMIN only
//
// The home page reads the list; the dashboard's Posts screen
// (super admin only) writes it.
// ============================================================

import { authenticate } from '@feathersjs/authentication'
import { BadRequest, Forbidden } from '@feathersjs/errors'
import type { HookContext } from '@feathersjs/feathers'
import { isSuperAdmin } from '../../roles.js'
import { turso } from '../../turso.js'
import { tursoService, type Row } from '../../turso-service.js'
import type { Application } from '../../types.js'
import { postsTable } from './posts.model.js'

export interface Post {
  _id: string
  title: string
  body: string
  authorName: string | null
  authorEmail: string | null
  showOnHome: boolean
  createdAt: string
  updatedAt: string
}

const MAX_TITLE = 200
const MAX_BODY = 10_000
const DEFAULT_LIMIT = 3
const MAX_LIMIT = 50

// The table's own service, for storage; the methods below add
// validation, paging and the super-admin gate around it.
const store = tursoService(postsTable)

const fromRow = (row: unknown): Post => {
  const r = row as Record<string, unknown>
  return {
    _id: String(r._id),
    title: String(r.title),
    body: String(r.body),
    authorName: (r.authorName as string | null) ?? null,
    authorEmail: (r.authorEmail as string | null) ?? null,
    showOnHome: r.showOnHome === undefined || r.showOnHome === null ? true : Number(r.showOnHome) === 1,
    createdAt: String(r.createdAt),
    updatedAt: String(r.updatedAt),
  }
}

// Existing tables were made before posts could be hidden from the home
// page: add the column, defaulting every existing post to shown.
export async function ensurePostsTable(): Promise<void> {
  const info = await turso().execute('PRAGMA table_info(posts)')
  const have = new Set(info.rows.map((row) => String((row as unknown as Record<string, unknown>).name)))
  if (!have.has('showOnHome')) {
    await turso().execute('ALTER TABLE posts ADD COLUMN showOnHome INTEGER NOT NULL DEFAULT 1')
  }
}

const showFlag = (value: unknown, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  if (typeof value === 'boolean') return value
  if (value === 1 || value === 0) return value === 1
  if (typeof value === 'string' && (value === '1' || value === '0' || value.toLowerCase() === 'true' || value.toLowerCase() === 'false')) {
    return value === '1' || value.toLowerCase() === 'true'
  }
  throw new BadRequest('showOnHome must be true or false.')
}

// Keep only the simple formatting the post editor produces,
// dropping scripts, styles and every attribute.
const RICH_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'ul', 'ol', 'li', 'p', 'br', 'div', 'span'])
const cleanBody = (value: unknown): string => {
  if (typeof value !== 'string') return ''
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?([a-z0-9]+)[^>]*>/gi, (full, tag: string) => {
      const name = tag.toLowerCase()
      if (!RICH_TAGS.has(name)) return ''
      return full.startsWith('</') ? `</${name}>` : `<${name}>`
    })
    .trim()
}
const bodyText = (clean: string): string => clean.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()

function refusal(data: { title?: unknown; body?: unknown }): { field: string; message: string } | null {
  if (typeof data.title !== 'string' || !data.title.trim()) {
    return { field: 'title', message: 'A title is required.' }
  }
  if (data.title.trim().length > MAX_TITLE) {
    return { field: 'title', message: `Keep the title under ${MAX_TITLE} characters.` }
  }
  const body = cleanBody(data.body)
  if (!bodyText(body)) {
    return { field: 'body', message: 'Write something for the post.' }
  }
  if (body.length > MAX_BODY) {
    return { field: 'body', message: `Keep the post under ${MAX_BODY} characters.` }
  }
  return null
}

const pageArgs = (query: Row): { limit: number; skip: number } => {
  const rawLimit = Number(query.$limit ?? DEFAULT_LIMIT)
  const limit = Number.isFinite(rawLimit) ? Math.min(MAX_LIMIT, Math.max(1, Math.trunc(rawLimit))) : DEFAULT_LIMIT
  const rawSkip = Number(query.$skip ?? 0)
  const skip = Number.isFinite(rawSkip) ? Math.max(0, Math.trunc(rawSkip)) : 0
  return { limit, skip }
}

// Only a super admin may write, edit or delete posts.
const requireSuperAdmin = (context: HookContext): void => {
  if (!isSuperAdmin(context.params.user)) {
    throw new Forbidden('Only a super admin can write posts.')
  }
}

interface Caller {
  name?: unknown
  email?: unknown
}

const posts = {
  async find(params: { query?: Row } = {}): Promise<{ data: Post[]; total: number; limit: number; skip: number }> {
    const query = params.query ?? {}
    const { limit, skip } = pageArgs(query)
    // The home page asks for showOnHome=1 only; the admin list omits it.
    const filterShow =
      query.showOnHome === undefined || query.showOnHome === null || query.showOnHome === ''
        ? null
        : showFlag(query.showOnHome, true)
    const where = filterShow === null ? '' : ' WHERE showOnHome = ?'
    const filterArgs = filterShow === null ? [] : [filterShow ? 1 : 0]
    const totalResult = await turso().execute({
      sql: `SELECT COUNT(*) AS n FROM posts${where}`,
      args: filterArgs,
    })
    const total = Number((totalResult.rows[0] as unknown as Record<string, unknown>).n)
    const result = await turso().execute({
      sql: `SELECT * FROM posts${where} ORDER BY createdAt DESC LIMIT ? OFFSET ?`,
      args: [...filterArgs, limit, skip],
    })
    return { data: result.rows.map(fromRow), total, limit, skip }
  },

  async get(id: string): Promise<Post> {
    return fromRow(await store.get(id))
  },

  async create(data: Row, params: { user?: Caller } = {}): Promise<Post> {
    const problem = refusal(data)
    if (problem) throw new BadRequest(problem.message, { errors: { [problem.field]: problem.message } })
    const user = params.user
    const showOnHome = showFlag(data.showOnHome, true)
    return fromRow(
      await store.create({
        title: String(data.title).trim().slice(0, MAX_TITLE),
        body: cleanBody(data.body).slice(0, MAX_BODY),
        // Posts speak for the foundation, not for the admin personally.
        authorName: 'Nepal Bipolar Foundation',
        authorEmail: typeof user?.email === 'string' ? user.email : null,
        showOnHome: showOnHome ? 1 : 0,
      }),
    )
  },

  async patch(id: string, data: Row): Promise<Post> {
    const current = fromRow(await store.get(id))
    const merged = {
      title: typeof data.title === 'string' ? data.title : current.title,
      body: typeof data.body === 'string' ? data.body : current.body,
    }
    const problem = refusal(merged)
    if (problem) throw new BadRequest(problem.message, { errors: { [problem.field]: problem.message } })
    const showOnHome = showFlag(data.showOnHome, current.showOnHome)
    return fromRow(
      await store.patch(id, {
        title: merged.title.trim().slice(0, MAX_TITLE),
        body: cleanBody(merged.body).slice(0, MAX_BODY),
        showOnHome: showOnHome ? 1 : 0,
      }),
    )
  },

  async remove(id: string): Promise<Post> {
    return fromRow(await store.remove(id))
  },
}

export const postsService = (app: Application): void => {
  app.use('posts', posts as never)

  app.service('posts').hooks({
    before: {
      // Reading is public (the home page); writing is the super admin's.
      create: [authenticate('jwt'), requireSuperAdmin],
      patch: [authenticate('jwt'), requireSuperAdmin],
      remove: [authenticate('jwt'), requireSuperAdmin],
    },
  })
}
