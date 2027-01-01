// ============================================================
// banners.service.ts — Editable home page banners, kept in Turso.
//
//   GET    /banners       public: every banner, newest first
//   POST   /banners       SUPER_ADMIN only: add a banner
//   PATCH  /banners/:id   SUPER_ADMIN only: edit a banner or
//                         switch it on and off
//   DELETE /banners/:id   SUPER_ADMIN only: remove a banner
//
// Banners are kept as history rows; at most one may be enabled
// at a time (switching one on switches every other off). The home
// page shows the enabled banner; the dashboard's Banner screen
// (super admin only) manages them.
// ============================================================

import { authenticate } from '@feathersjs/authentication'
import { BadRequest, Forbidden, NotFound } from '@feathersjs/errors'
import type { HookContext } from '@feathersjs/feathers'
import { randomUUID } from 'node:crypto'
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

const requireSuperAdmin = (context: HookContext): void => {
  if (!isSuperAdmin(context.params.user)) {
    throw new Forbidden('Only a super admin can edit banners.')
  }
}

async function readBanner(id: string): Promise<HomeBanner> {
  const result = await turso().execute({ sql: 'SELECT * FROM banners WHERE _id = ?', args: [id] })
  if (result.rows.length === 0) throw new NotFound(`No banner with id ${id}`)
  return fromRow(result.rows[0])
}

const checkText = (data: Record<string, unknown>): { title: string; message: string } => {
  if (data.title !== undefined && typeof data.title !== 'string') {
    throw new BadRequest('title must be text.')
  }
  if (data.message !== undefined && typeof data.message !== 'string') {
    throw new BadRequest('message must be text.')
  }
  const title = typeof data.title === 'string' ? data.title.trim() : ''
  const message = typeof data.message === 'string' ? data.message.trim() : ''
  if (title.length > MAX_TITLE) throw new BadRequest(`Keep the title under ${MAX_TITLE} characters.`)
  if (message.length > MAX_MESSAGE) throw new BadRequest(`Keep the message under ${MAX_MESSAGE} characters.`)
  if (!title && !message) throw new BadRequest('Add a title or a message for the banner.')
  return { title, message }
}

const toFlag = (value: unknown): boolean => {
  if (typeof value !== 'boolean') throw new BadRequest('enabled must be true or false.')
  return value
}

const banners = {
  async find(): Promise<HomeBanner[]> {
    const result = await turso().execute({
      sql: 'SELECT * FROM banners ORDER BY createdAt DESC',
    })
    // Old blank placeholder rows are not banners to show.
    return result.rows.map(fromRow).filter((b) => b.title.trim() !== '' || b.message.trim() !== '')
  },

  async create(data: Record<string, unknown>): Promise<HomeBanner> {
    const { title, message } = checkText(data)
    const enabled = data.enabled === undefined ? false : toFlag(data.enabled)
    const id = randomUUID()
    const now = new Date().toISOString()
    if (enabled) {
      await turso().execute({ sql: 'UPDATE banners SET enabled = 0, updatedAt = ? WHERE enabled = 1', args: [now] })
    }
    await turso().execute({
      sql: 'INSERT INTO banners (_id, title, message, enabled, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)',
      args: [id, title, message, enabled ? 1 : 0, now, now],
    })
    return { _id: id, title, message, enabled, createdAt: now, updatedAt: now }
  },

  async patch(id: string, data: Record<string, unknown>): Promise<HomeBanner> {
    const current = await readBanner(id)
    const title = data.title === undefined ? current.title : checkText({ title: data.title, message: current.message }).title
    const message =
      data.message === undefined ? current.message : checkText({ title, message: data.message }).message
    if (!title && !message) throw new BadRequest('Add a title or a message for the banner.')
    const enabled = data.enabled === undefined ? current.enabled : toFlag(data.enabled)
    const now = new Date().toISOString()
    if (enabled) {
      // Only one banner may be on at a time.
      await turso().execute({
        sql: 'UPDATE banners SET enabled = 0, updatedAt = ? WHERE enabled = 1 AND _id <> ?',
        args: [now, id],
      })
    }
    await turso().execute({
      sql: 'UPDATE banners SET title = ?, message = ?, enabled = ?, updatedAt = ? WHERE _id = ?',
      args: [title, message, enabled ? 1 : 0, now, id],
    })
    return { ...current, title, message, enabled, updatedAt: now }
  },

  async remove(id: string): Promise<HomeBanner> {
    const current = await readBanner(id)
    await turso().execute({ sql: 'DELETE FROM banners WHERE _id = ?', args: [id] })
    return current
  },
}

export const bannersService = (app: Application): void => {
  app.use('banners', banners as never)

  app.service('banners').hooks({
    before: {
      // Reading is public (the home page); writing is the super admin's.
      create: [authenticate('jwt'), requireSuperAdmin],
      patch: [authenticate('jwt'), requireSuperAdmin],
      remove: [authenticate('jwt'), requireSuperAdmin],
    },
  })
}
