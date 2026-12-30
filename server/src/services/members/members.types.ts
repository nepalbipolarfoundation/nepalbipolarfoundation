// ============================================================
// members.types.ts — The shape of a club member, as the API
// sends and receives it. The row in Turso is in members.service.ts.
// ============================================================

export type MemberStatus = 'pending' | 'approved' | 'rejected'

export interface Member {
  id: string
  fullName: string
  dateOfBirth: string
  gender: string | null
  phone: string
  email: string | null
  address: string | null
  district: string | null
  membershipType: string
  emergencyName: string | null
  emergencyPhone: string | null
  joinedAt: string
  consentAt: string
  status: MemberStatus
  reviewedAt: string | null
  reviewedBy: string | null
  reviewNote: string | null
  // The login account this profile belongs to, when submitted while
  // signed in. Null for a public sign-up with no account yet.
  userId: string | null
  // The account's profile photo (users.avatar), joined in for
  // display. Null until the member uploads one on their profile.
  avatar: string | null
}

// What a sign-up form posts. Consent must be true; the server
// stamps consentAt itself, so a client cannot choose the date.
// Status always starts as 'pending' — only a super admin may approve.
export interface NewMember {
  fullName: string
  dateOfBirth: string
  gender?: string
  phone: string
  email?: string
  address?: string
  district?: string
  membershipType?: string
  emergencyName?: string
  emergencyPhone?: string
  consent: boolean
}
