// ============================================================
// sign-in.service.ts — Signing in (and registering) by email link.
//
//   POST /sign-in-links    { email }        → emails a sign-in link
//   POST /sign-in-tokens   { token }        → { accessToken, user }
//
// Entering an email registers it as a member account if it has none
// yet, then emails the link either way — the inbox proves the
// address, so no separate sign-up form is needed. The link is
// single-use and expires after 15 minutes. Membership details are
// completed afterwards on the member profile, which a super admin
// approves (see services/members).
//
// The link opens the client with ?signin=<token>; the client trades
// the token for the JWT it keeps.
// ============================================================

import { BadRequest } from '@feathersjs/errors'
import { createHash, randomBytes } from 'node:crypto'
import { sendMail } from '../../mail.js'
import { tursoService } from '../../turso-service.js'
import type { Application } from '../../types.js'
import { signInLinksTable } from './sign-in-links.model.js'

const LIFETIME_MS = 15 * 60 * 1000
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Internal only: never mounted as a service, so nobody can list the rows.
const links = tursoService(signInLinksTable)

const hash = (token: string): string => createHash('sha256').update(token).digest('hex')

const escape = (text: string): string =>
  text.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch)

// Where the emailed link points, chosen by where the sign-in was
// asked for:
//
//   PUBLIC_APP_URL=https://nepalbipolarfoundation.org   (the live site)
//   LOCAL_APP_URL=http://localhost:5173                 (local dev)
//
// A request from a local host (localhost / 127.0.0.1) gets the
// LOCAL_APP_URL link; a request from the public domain gets the
// PUBLIC_APP_URL link. With no request host (internal calls), the
// environment decides: on Render (RENDER=true) or production the
// public domain, anywhere else local. Each variable falls back to
// its usual default when unset.
const trimmed = (value: string | undefined): string | undefined => {
  const text = value?.trim()
  return text ? text.replace(/\/$/, '') : undefined
}

interface LinkParams {
  headers?: Record<string, unknown>
  req?: { headers?: Record<string, unknown> }
}

function appBaseUrl(params?: LinkParams): string {
  const hostValue = params?.headers?.host ?? params?.req?.headers?.host
  const host = typeof hostValue === 'string' ? hostValue.trim().toLowerCase() : ''
  const localAppUrl = trimmed(process.env.LOCAL_APP_URL) ?? 'http://localhost:5173'
  const publicAppUrl = trimmed(process.env.PUBLIC_APP_URL) ?? 'https://nepalbipolarfoundation.org'

  if (host) {
    return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ? localAppUrl : publicAppUrl
  }
  return process.env.RENDER === 'true' || process.env.NODE_ENV === 'production' ? publicAppUrl : localAppUrl
}

async function sendLink(
  data: Record<string, unknown>,
  app: Application,
  params?: LinkParams,
): Promise<{ message: string }> {
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
  if (!EMAIL.test(email)) {
    throw new BadRequest('Enter a valid email address.', { errors: { email: 'Enter a valid email address.' } })
  }

  let [account] = await app.service('users').find({ query: { email } })
  if (!account) {
    // Register the address as a member account. The name is only a
    // starting point from the address itself; the member replaces it
    // on their profile. The password is random — sign-in is by link.
    const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim()
    const name = local ? local.replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 120) : email
    try {
      account = await app.service('users').create({
        name,
        email,
        password: randomBytes(24).toString('base64url'),
      })
    } catch {
      // A racing request registered it first; use that account.
      ;[account] = await app.service('users').find({ query: { email } })
      if (!account) throw new BadRequest('Enter a valid email address.', { errors: { email: 'Enter a valid email address.' } })
    }
  }

  const token = randomBytes(32).toString('base64url')
  await links.create({
    email,
    tokenHash: hash(token),
    expiresAt: new Date(Date.now() + LIFETIME_MS).toISOString(),
    usedAt: null,
  })

  const who = escape(String(account.name))
  const base = appBaseUrl(params)
  const url = `${base}/?signin=${token}`
  await sendMail({
    to: email,
    subject: 'Your sign-in link',
    text: `Hello ${account.name},\n\nOpen this link to sign in. It works once and expires in 15 minutes:\n\n${url}\n\nIf you did not ask for this, ignore this email.`,
    html: `<p>Hello ${who},</p><p>Open this link to sign in. It works once and expires in 15 minutes:</p><p><a href="${url}">${url}</a></p><p>If you did not ask for this, ignore this email.</p>`,
  })
  return { message: 'A sign-in link is on its way. Check your inbox.' }
}

async function redeem(data: Record<string, unknown>, app: Application): Promise<{ accessToken: string; user: Record<string, unknown> }> {
  const token = typeof data.token === 'string' ? data.token : ''
  const [row] = token ? await links.find({ query: { tokenHash: hash(token) } }) : []
  const invalid = 'This link is not valid any more. Ask for a new one.'
  if (!row || row.usedAt || Date.parse(String(row.expiresAt)) < Date.now()) throw new BadRequest(invalid)

  await links.patch(String(row._id), { usedAt: new Date().toISOString() })

  const [user] = await app.service('users').find({ query: { email: String(row.email) } })
  if (!user) throw new BadRequest(invalid)

  const account = { ...user }
  delete account.password
  const accessToken = await app.service('authentication').createAccessToken({ sub: String(user._id) })
  return { accessToken, user: account }
}

export const signIn = (app: Application): void => {
  app.use('sign-in-links', {
    create: (data: Record<string, unknown>, params?: LinkParams) => sendLink(data, app, params),
  } as never)
  app.use('sign-in-tokens', { create: (data: Record<string, unknown>) => redeem(data, app) } as never)
}
