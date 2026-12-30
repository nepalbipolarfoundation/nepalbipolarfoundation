// ============================================================
// mail.ts — Sends email, through Brevo's HTTPS API when a key
// is set, otherwise through an SMTP server.
//
//   BREVO_API_KEY  Brevo API key (xkeysib-…). When set, mail goes
//                  through https://api.brevo.com/v3/smtp/email on
//                  port 443. This matters on Render's free tier,
//                  which BLOCKS outbound SMTP ports (25/465/587):
//                  an SMTP send there hangs until it times out —
//                  exactly the "Connection timeout" the login
//                  screen showed. HTTPS has no such block.
//                  Brevo note: API keys can be IP-restricted
//                  (app.brevo.com/security/authorised_ips); a
//                  hosted app's egress IP changes, so turn the
//                  restriction off for this key.
//   SMTP_HOST      e.g. smtp-relay.brevo.com (fallback path)
//   SMTP_PORT      465 (SSL) or 587 (STARTTLS); default 587
//   SMTP_SECURE    true for port 465; default false
//   SMTP_USER      the Brevo login email
//   SMTP_PASS      the Brevo SMTP key (xsmtpsib-…)
//   MAIL_FROM      the sender shown to the reader, e.g.
//                  "Nepal Bipolar Foundation <nepal.bipolar.foundation@gmail.com>"
//
// With neither BREVO_API_KEY nor SMTP_HOST nothing is sent and
// the request fails: a sign-in link that never leaves the server
// is worse than an error.
// ============================================================

import nodemailer, { type Transporter } from 'nodemailer'
import './env.js'

export interface Message {
  to: string
  subject: string
  text: string
  html: string
}

let transporter: Transporter | undefined

function transport(): Transporter {
  if (!transporter) {
    const host = process.env.SMTP_HOST
    if (!host) throw new Error('Email is not set up: SMTP_HOST is missing from .env')
    transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? '' }
        : undefined,
      // Fail in seconds, not minutes, when the port is unreachable.
      connectionTimeout: 10_000,
      socketTimeout: 10_000,
    })
  }
  return transporter
}

const senderOf = (from: string): { email: string; name?: string } => {
  const match = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/)
  if (!match) return { email: from.trim() }
  const name = match[1].replace(/^"|"$/g, '').trim()
  return name ? { email: match[2].trim(), name } : { email: match[2].trim() }
}

async function sendViaBrevoApi(apiKey: string, from: string, message: Message): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  let res: Response
  try {
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: senderOf(from),
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
      signal: controller.signal,
    })
  } catch (error) {
    throw new Error(
      error instanceof Error && error.name === 'AbortError'
        ? 'Email service timed out. Please try again.'
        : `Email service unreachable: ${error instanceof Error ? error.message : String(error)}`,
    )
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) {
    throw new Error(`Brevo API rejected the email (${res.status}): ${(await res.text()).slice(0, 300)}`)
  }
}

export async function sendMail(message: Message): Promise<void> {
  const from = process.env.MAIL_FROM ?? process.env.SMTP_USER
  if (!from) throw new Error('Email is not set up: MAIL_FROM is missing from .env')
  const apiKey = process.env.BREVO_API_KEY
  if (apiKey) {
    await sendViaBrevoApi(apiKey, from, message)
    return
  }
  const info = await transport().sendMail({ from, ...message })
  // Set only by an Ethereal test account: the link to read the message.
  const preview = nodemailer.getTestMessageUrl(info)
  if (preview) console.log(`Email preview: ${preview}`)
}
