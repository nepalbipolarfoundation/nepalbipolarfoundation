// ============================================================
// banners.service.ts — The home page's editable banner, in Turso.
//
//   GET   /banners        public: the single banner row
//   PATCH /banners/home   SUPER_ADMIN only: edit title/message or
//                         switch it on and off
//
// The home page shows the banner only while enabled; the dashboard's
// Banner screen (super admin only) edits it.
// ============================================================

import { authenticate } from '@feathersjs/authentication'
import { BadRequest, Forbidden, NotFound } from '@feathersjs/errors'
import type { HookContext } from '@feathersjs/feathers'
import { isSuperAdmin } from '../../roles.js'
import { turso } from '../../turso.js'
import type { Application } from '../../types.js'

export interface HomeBanner {
  _id: string
  title: string
  message: string
  enabled: boolean
  createdAt: string
  updatedAt: string
}

const ID = 'home'
const MAX_TITLE = 200
const MAX_MESSAGE = 2000

const fromRow = (row: unknown): HomeBanner => {
  const r = row as Record<string, unknown>
  return {
    _id: String(r._id),
    title: String(r.title ?? ''),
    message: String(r.message ?? ''),
    enabled: Number(r.enabled) === 1,
    createdAt: String(r.createdAt),
    updatedAt: String(r.updatedAt),
  }
}

// Make sure the one banner row exists at startup.
export async function ensureBanner(): Promise<void> {
  const now = new Date().toISOString()
  await turso().execute({
    sql: `INSERT OR IGNORE INTO banners (_id, title, message, enabled, createdAt, updatedAt)
          VALUES (?, '', '', 0, ?, ?)`,
    args: [ID, now, now],
  })
}

const requireSuperAdmin = (context: HookContext): void => {
  if (!isSuperAdmin(context.params.user)) {
    throw new Forbidden('Only a super admin can edit the banner.')
  }
}

async function readBanner(): Promise<HomeBanner> {
  const result = await turso().execute({ sql: 'SELECT * FROM banners WHERE _id = ?', args: [ID] })
  if (result.rows.length === 0) {
    await ensureBanner()
    return readBanner()
  }
  return fromRow(result.rows[0])
}

const banners = {
  async find(): Promise<HomeBanner[]> {
    return [await readBanner()]
  },

  async patch(id: string, data: Record<string, unknown>): Promise<HomeBanner> {
    if (id !== ID) throw new NotFound(`No banner with id ${id}`)
    const current = await readBanner()

    let title = current.title
    if (data.title !== undefined) {
      if (typeof data.title !== 'string') throw new BadRequest('title must be text.')
      if (data.title.trim().length > MAX_TITLE) {
        throw new BadRequest(`Keep the title under ${MAX_TITLE} characters.`)
      }
      title = data.title.trim()
    }
    let message = current.message
    if (data.message !== undefined) {
      if (typeof data.message !== 'string') throw new BadRequest('message must be text.')
      if (data.message.trim().length > MAX_MESSAGE) {
        throw new BadRequest(`Keep the message under ${MAX_MESSAGE} characters.`)
      }
      message = data.message.trim()
    }
    let enabled = current.enabled
    if (data.enabled !== undefined) {
      if (typeof data.enabled !== 'boolean') throw new BadRequest('enabled must be true or false.')
      enabled = data.enabled
    }

    const now = new Date().toISOString()
    await turso().execute({
      sql: 'UPDATE banners SET title = ?, message = ?, enabled = ?, updatedAt = ? WHERE _id = ?',
      args: [title, message, enabled ? 1 : 0, now, ID],
    })
    return { ...current, title, message, enabled, updatedAt: now }
  },
}

export const bannersService = (app: Application): void => {
  app.use('banners', banners as never)

  app.service('banners').hooks({
    before: {
      // Reading is public (the home page); editing is the super admin's.
      patch: [authenticate('jwt'), requireSuperAdmin],
    },
  })
}
