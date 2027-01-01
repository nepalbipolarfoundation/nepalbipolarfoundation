// ============================================================
// members.service.ts — The club's members, kept in Turso.
//
// A member's details live here, separate from the login account.
// The member completes them on their profile and submits them for
// approval; every application starts (and re-starts, after an edit
// to an approved or rejected profile) as 'pending'.
//
//   - A super admin only VIEWS applications and makes the one
//     approve/reject decision on a pending one — rejecting needs
//     feedback, which the member then sees on their profile. A
//     super admin cannot edit member details or delete them.
//   - A member can view and edit only their own record. Saving an
//     approved profile sends it back for approval; saving a
//     rejected one (their fix for the feedback) resubmits it.
//   - find/get as a non-super-admin always return only the
//     caller's own record, never anyone else's personal details.
// ============================================================

import { authenticate } from '@feathersjs/authentication'
import { BadRequest, Conflict, Forbidden, NotFound } from '@feathersjs/errors'
import type { HookContext } from '@feathersjs/feathers'
import { randomUUID } from 'node:crypto'
import { isSuperAdmin } from '../../roles.js'
import { turso } from '../../turso.js'
import type { Application } from '../../types.js'
import type { Member, MemberStatus, NewMember } from './members.types.js'

const STATUSES: MemberStatus[] = ['pending', 'approved', 'rejected']

const ADD_COLUMNS: [string, string][] = [
  ['status', `TEXT NOT NULL DEFAULT 'pending'`],
  ['reviewed_at', 'TEXT'],
  ['reviewed_by', 'TEXT'],
  ['review_note', 'TEXT'],
  ['user_id', 'TEXT'],
]

export async function ensureMembersTable(): Promise<void> {
  await turso().execute(`
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      gender TEXT,
      phone TEXT NOT NULL,
      email TEXT,
      address TEXT,
      district TEXT,
      membership_type TEXT NOT NULL DEFAULT 'general',
      emergency_name TEXT,
      emergency_phone TEXT,
      joined_at TEXT NOT NULL,
      consent_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      reviewed_at TEXT,
      reviewed_by TEXT,
      review_note TEXT,
      user_id TEXT
    )
  `)
  // An existing table made before a column was added: add it.
  const info = await turso().execute(`PRAGMA table_info(members)`)
  const have = new Set(info.rows.map((row) => String((row as unknown as Record<string, unknown>).name)))
  for (const [column, definition] of ADD_COLUMNS) {
    if (!have.has(column)) await turso().execute(`ALTER TABLE members ADD COLUMN ${column} ${definition}`)
  }
  await turso().execute(`UPDATE members SET status = 'pending' WHERE status IS NULL OR status = ''`)
}

const optional = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed.slice(0, max)
}

// Keep only the simple formatting the feedback editor produces,
// dropping scripts, styles and every attribute.
const RICH_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'ul', 'ol', 'li', 'p', 'br', 'div', 'span'])
const richNote = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null
  const clean = value
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?([a-z0-9]+)[^>]*>/gi, (full, tag: string) => {
      const name = tag.toLowerCase()
      if (!RICH_TAGS.has(name)) return ''
      return full.startsWith('</') ? `</${name}>` : `<${name}>`
    })
    .trim()
  return clean === '' || clean.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim() === '' ? null : clean.slice(0, max)
}

// Returns the first problem with a sign-up, under its field name.
function refusal(data: NewMember): { field: string; message: string } | null {
  const dob = typeof data.dateOfBirth === 'string' ? new Date(data.dateOfBirth) : null
  const today = new Date().toISOString().slice(0, 10)
  if (!data.fullName?.trim()) return { field: 'fullName', message: 'Full name is required.' }
  if (!dob || Number.isNaN(dob.getTime()) || !/^\d{4}-\d{2}-\d{2}$/.test(data.dateOfBirth) || data.dateOfBirth > today) {
    return { field: 'dateOfBirth', message: 'Enter a valid date of birth.' }
  }
  if (!/^[0-9+\-\s()]{6,30}$/.test(data.phone?.trim() ?? '')) {
    return { field: 'phone', message: 'Enter a valid phone number.' }
  }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) {
    return { field: 'email', message: 'Enter a valid email address.' }
  }
  if (data.consent !== true) return { field: 'consent', message: 'Agree to the data policy to join.' }
  return null
}

function toMember(row: Record<string, unknown>): Member {
  const status = STATUSES.includes(row.status as MemberStatus) ? (row.status as MemberStatus) : 'pending'
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    dateOfBirth: String(row.date_of_birth),
    gender: (row.gender as string | null) ?? null,
    phone: String(row.phone),
    email: (row.email as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    district: (row.district as string | null) ?? null,
    membershipType: String(row.membership_type ?? 'general'),
    emergencyName: (row.emergency_name as string | null) ?? null,
    emergencyPhone: (row.emergency_phone as string | null) ?? null,
    joinedAt: String(row.joined_at),
    consentAt: String(row.consent_at),
    status,
    reviewedAt: (row.reviewed_at as string | null) ?? null,
    reviewedBy: (row.reviewed_by as string | null) ?? null,
    reviewNote: (row.review_note as string | null) ?? null,
    userId: (row.user_id as string | null) ?? null,
    avatar: (row.avatar as string | null) ?? null,
  }
}

// The member's rows with their account's photo joined in: matched
// by the linked account, or by address for rows made before the
// link existed.
const JOINED = `SELECT m.*, u.avatar AS avatar FROM members m
  LEFT JOIN users u ON u._id = m.user_id OR (m.user_id IS NULL AND lower(u.email) = lower(m.email))`

async function getRow(id: string): Promise<Member> {
  const result = await turso().execute({ sql: `${JOINED} WHERE m.id = ?`, args: [id] })
  if (result.rows.length === 0) throw new NotFound(`No member application with id ${id}`)
  return toMember(result.rows[0] as unknown as Record<string, unknown>)
}

interface Caller {
  _id?: unknown
  email?: unknown
  roles?: unknown
}

const callerEmail = (user: Caller | undefined): string | null =>
  typeof user?.email === 'string' ? user.email.trim().toLowerCase() : null

const owns = (member: Member, user: Caller | undefined): boolean => {
  if (!user) return false
  if (member.userId && String(user._id) === member.userId) return true
  const email = callerEmail(user)
  return !!email && !!member.email && member.email.toLowerCase() === email
}

// The signed-in user, if any — for POST /members, which stays open
// to a visitor with a sign-up form but links the row to the account
// when a member submits their own profile while logged in.
const optionalAuthenticate = async (context: HookContext): Promise<void> => {
  try {
    await authenticate('jwt')(context)
  } catch {
    // Not signed in — continue as a visitor.
  }
}

const members = {
  async find(params: { user?: Caller; query?: { status?: unknown } } = {}): Promise<Member[]> {
    const status = params.query?.status
    if (status !== undefined && !STATUSES.includes(status as MemberStatus)) {
      throw new BadRequest('status must be pending, approved or rejected.')
    }
    const where: string[] = []
    const args: string[] = []
    if (status) {
      where.push('m.status = ?')
      args.push(String(status))
    }
    // A non-super-admin member sees only their own record(s). An
    // internal call (no user, no provider) is trusted server code.
    if (params.user && !isSuperAdmin(params.user)) {
      where.push('(m.user_id = ? OR lower(m.email) = ?)')
      args.push(String(params.user._id ?? ''), callerEmail(params.user) ?? '')
    }
    const clause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
    const result = await turso().execute({
      sql: `${JOINED}${clause} ORDER BY m.joined_at DESC`,
      args,
    })
    return result.rows.map((row) => toMember(row as unknown as Record<string, unknown>))
  },

  async get(id: string, params: { user?: Caller } = {}): Promise<Member> {
    const member = await getRow(id)
    if (params.user && !isSuperAdmin(params.user) && !owns(member, params.user)) {
      throw new Forbidden('You can only view your own member profile.')
    }
    return member
  },

  async create(
    data: NewMember,
    params: { user?: Caller } = {},
  ): Promise<Member> {
    const problem = refusal(data)
    if (problem) throw new BadRequest(problem.message, { errors: { [problem.field]: problem.message } })

    const userId = params.user?._id ? String(params.user._id) : null
    const email = userId
      ? (callerEmail(params.user) ?? optional(data.email, 254)?.toLowerCase() ?? null)
      : (optional(data.email, 254)?.toLowerCase() ?? null)

    // One member profile per account (or per address).
    if (userId || email) {
      const existing = await turso().execute({
        sql: 'SELECT id FROM members WHERE user_id = ? OR lower(email) = ? LIMIT 1',
        args: [userId ?? '', email ?? ''],
      })
      if (existing.rows.length > 0) {
        throw new Conflict('This member already has a profile. Edit it instead of submitting a new one.', {
          errors: { email: 'This member already has a profile. Edit it instead of submitting a new one.' },
        })
      }
    }

    const now = new Date().toISOString()
    // A super admin's own profile needs no approval.
    const status: MemberStatus = isSuperAdmin(params.user) ? 'approved' : 'pending'
    const member: Member = {
      id: randomUUID(),
      fullName: data.fullName.trim().slice(0, 120),
      dateOfBirth: data.dateOfBirth,
      gender: optional(data.gender, 40),
      phone: data.phone.trim(),
      email,
      address: optional(data.address, 300),
      district: optional(data.district, 80),
      membershipType: optional(data.membershipType, 40) ?? 'general',
      emergencyName: optional(data.emergencyName, 120),
      emergencyPhone: optional(data.emergencyPhone, 30),
      joinedAt: now,
      consentAt: now,
      status,
      reviewedAt: null,
      reviewedBy: null,
      reviewNote: null,
      userId,
      avatar: null,
    }

    await turso().execute({
      sql: `INSERT INTO members (id, full_name, date_of_birth, gender, phone, email, address, district,
              membership_type, emergency_name, emergency_phone, joined_at, consent_at, status, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        member.id, member.fullName, member.dateOfBirth, member.gender, member.phone, member.email,
        member.address, member.district, member.membershipType, member.emergencyName,
        member.emergencyPhone, member.joinedAt, member.consentAt, status, member.userId,
      ],
    })
    // Read back so the response carries the account's photo too.
    return getRow(member.id)
  },

  async patch(
    id: string,
    data: Record<string, unknown>,
    params: { user?: Caller } = {},
  ): Promise<Member> {
    const current = await getRow(id)
    const user = params.user

    // ---- Super admin: the one approve/reject decision, nothing else ----
    // A super admin editing their own profile (no decision, owns it)
    // is handled by the member branch below.
    if (isSuperAdmin(user) && (data?.status !== undefined || !owns(current, user))) {
      const status = data?.status
      if (status !== 'approved' && status !== 'rejected') {
        throw new BadRequest('status must be approved or rejected.', { errors: { status: 'status must be approved or rejected.' } })
      }
      if (current.status !== 'pending') {
        throw new BadRequest('This application has already been decided and cannot be changed.', {
          errors: { status: 'This application has already been decided and cannot be changed.' },
        })
      }
      const reviewNote = richNote(data.reviewNote, 5000)
      if (status === 'rejected' && !reviewNote) {
        throw new BadRequest('Tell the applicant why the request is rejected.', {
          errors: { reviewNote: 'Tell the applicant why the request is rejected.' },
        })
      }
      const now = new Date().toISOString()
      const reviewer = callerEmail(user) ?? optional(user?._id, 254)
      await turso().execute({
        sql: 'UPDATE members SET status = ?, reviewed_at = ?, reviewed_by = ?, review_note = ? WHERE id = ?',
        args: [status, now, reviewer, reviewNote, id],
      })
      return getRow(id)
    }

    // ---- Member: edit their own details and (re)submit for approval ----
    if (!user || !owns(current, user)) {
      throw new Forbidden('You can only update your own member profile.')
    }
    if (data.status !== undefined && data.status !== 'pending' && data.status !== current.status) {
      throw new Forbidden('Only a super admin can approve or reject a member application.')
    }
    const merged: NewMember = {
      fullName: typeof data.fullName === 'string' ? data.fullName : current.fullName,
      dateOfBirth: typeof data.dateOfBirth === 'string' ? data.dateOfBirth : current.dateOfBirth,
      gender: typeof data.gender === 'string' ? data.gender : (current.gender ?? undefined),
      phone: typeof data.phone === 'string' ? data.phone : current.phone,
      email: current.email ?? undefined,
      address: typeof data.address === 'string' ? data.address : (current.address ?? undefined),
      district: typeof data.district === 'string' ? data.district : (current.district ?? undefined),
      membershipType: typeof data.membershipType === 'string' ? data.membershipType : current.membershipType,
      emergencyName: typeof data.emergencyName === 'string' ? data.emergencyName : (current.emergencyName ?? undefined),
      emergencyPhone: typeof data.emergencyPhone === 'string' ? data.emergencyPhone : (current.emergencyPhone ?? undefined),
      consent: true, // already given when the application was first submitted
    }
    const problem = refusal(merged)
    if (problem) throw new BadRequest(problem.message, { errors: { [problem.field]: problem.message } })

    // Editing an approved or rejected profile sends it back to the
    // super admin as a fresh pending request; the old decision (and
    // its feedback) is cleared because the member has addressed it.
    // A super admin's own profile is never sent for approval.
    const resubmitting = current.status !== 'pending' && !isSuperAdmin(user)
    const nextStatus = isSuperAdmin(user)
      ? 'approved'
      : resubmitting || data.resubmit === true
        ? 'pending'
        : current.status
    await turso().execute({
      sql: `UPDATE members SET full_name = ?, date_of_birth = ?, gender = ?, phone = ?, address = ?,
              district = ?, membership_type = ?, emergency_name = ?, emergency_phone = ?,
              user_id = COALESCE(user_id, ?), status = ?,
              reviewed_at = CASE WHEN ? THEN NULL ELSE reviewed_at END,
              reviewed_by = CASE WHEN ? THEN NULL ELSE reviewed_by END,
              review_note = CASE WHEN ? THEN NULL ELSE review_note END
            WHERE id = ?`,
      args: [
        merged.fullName.trim().slice(0, 120),
        merged.dateOfBirth,
        optional(merged.gender, 40),
        merged.phone.trim(),
        optional(merged.address, 300),
        optional(merged.district, 80),
        optional(merged.membershipType, 40) ?? 'general',
        optional(merged.emergencyName, 120),
        optional(merged.emergencyPhone, 30),
        userIdOf(user),
        nextStatus,
        resubmitting ? 1 : 0,
        resubmitting ? 1 : 0,
        resubmitting ? 1 : 0,
        id,
      ],
    })
    return getRow(id)
  },
}

const userIdOf = (user: Caller | undefined): string | null => (user?._id ? String(user._id) : null)

export const membersService = (app: Application): void => {
  // GET /members/count — how many members have joined so far
  // (approved applications), for the home page. Public, and
  // registered BEFORE the members service so it is not read
  // as GET /members/:id with id "count".
  app.use('members/count', {
    // GET on the collection is Feathers' find; that is the call
    // GET /members/count makes.
    async find(): Promise<{ count: number; asOf: string }> {
      const result = await turso().execute(`SELECT COUNT(*) AS n FROM members WHERE status = 'approved'`)
      return {
        count: Number((result.rows[0] as unknown as Record<string, unknown>).n),
        asOf: new Date().toISOString().slice(0, 10),
      }
    },
  } as never)

  app.use('members', members as never)

  app.service('members').hooks({
    before: {
      // Reading or deciding needs a login; who may see what is
      // decided in the methods above (super admin: all, member: own).
      find: [authenticate('jwt')],
      get: [authenticate('jwt')],
      patch: [authenticate('jwt')],
      create: [optionalAuthenticate],
    },
  })
}
