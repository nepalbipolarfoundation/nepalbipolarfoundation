// ============================================================
// mail.ts — Sends email through an SMTP server.
//
// Any SMTP server works: Brevo (the one this project uses), Mailgun,
// Gmail (an app password), or the test server the project uses.
// The settings come from .env:
//
//   SMTP_HOST    e.g. smtp-relay.brevo.com
//   SMTP_PORT    587 (STARTTLS) or 465 (SSL); default 587
//   SMTP_SECURE  true for port 465; default false
//   SMTP_USER    the Brevo login email
//   SMTP_PASS    the Brevo SMTP key
//   MAIL_FROM    the sender shown to the reader, e.g.
//                "Nepal Bipolar Foundation <nepal.bipolar.foundation@gmail.com>"
//
// Without SMTP_HOST nothing is sent and the request fails: a sign-in
// link that never leaves the server is worse than an error.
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
    })
  }
  return transporter
}

export async function sendMail(message: Message): Promise<void> {
  const from = process.env.MAIL_FROM ?? process.env.SMTP_USER
  if (!from) throw new Error('Email is not set up: MAIL_FROM is missing from .env')
  const info = await transport().sendMail({ from, ...message })
  // Set only by an Ethereal test account: the link to read the message.
  const preview = nodemailer.getTestMessageUrl(info)
  if (preview) console.log(`Email preview: ${preview}`)
}
