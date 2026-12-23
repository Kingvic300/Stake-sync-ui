// Goal Pact: the API's shapes, and the words the screens share.

export type Rhythm = 'weekly' | 'biweekly' | 'monthly'
export type Answer = 'yes' | 'partly' | 'no'
export type PactStatus = 'active' | 'paused' | 'completed' | 'ended' | 'cancelled'
export type PartnerStatus = 'invited' | 'accepted' | 'declined' | 'expired' | 'left' | 'removed'
export type Reaction = 'cheer' | 'nudge'

interface PactBase {
  id: string
  goal: string
  rhythm: Rhythm
  timezone: string
  /** YYYY-MM-DD */
  startsOn: string
  deadline: string
  daysLeft: number
  status: PactStatus
  /** The final check-in's answer */
  result: Answer | null
  nextCheckInAt: string | null
  /** Set while a check-in can be answered */
  answerToken: string | null
}

/** GET /pacts */
export interface PactItem extends PactBase {
  answered: number
  partnerCount: number
  /** Newest first */
  checkIns: PactCheckIn[]
  /** Still to be sent */
  upcoming: number
}

export interface PactCheckIn {
  id: string
  dueAt: string
  isFinal: boolean
  status: 'waiting' | 'answered' | 'missed'
  answer: Answer | null
  note: string | null
  isLate: boolean
}

export interface PactPartner {
  id: string
  email: string
  name: string | null
  status: PartnerStatus
  invitedAt: string
}

/** GET /pacts/:id */
export interface PactDetail extends PactBase {
  reason: string | null
  showOnProfile: boolean
  canEdit: boolean
  partners: PactPartner[]
  checkIns: (PactCheckIn & { reactions: { type: Reaction; name: string }[] })[]
}

/** GET /pacts/preview */
export interface PactPreview {
  minDeadline: string
  maxDeadline: string
  dates: { at: string; isFinal: boolean }[]
}

/** GET /pact-links/check-in */
export interface CheckInPage {
  goal: string
  deadline: string
  daysLeft: number
  dueAt: string
  isFinal: boolean
  status: PactCheckIn['status']
  answer: Answer | null
  note: string | null
  pactStatus: PactStatus
  partners: number
}

/** GET /pact-links/partner. The goal is only there while the invite or the partnership is open. */
export interface PartnerPage {
  status: 'invited' | 'accepted' | 'declined' | 'expired'
  ownerName: string
  goal?: string
  deadline?: string
  rhythm?: Rhythm
  daysLeft?: number
  pactStatus?: PactStatus
  result?: Answer | null
  checkIns?: (PactCheckIn & { reaction: Reaction | null })[]
}

export const RHYTHMS: { value: Rhythm; label: string; every: string }[] = [
  { value: 'weekly', label: 'Weekly', every: 'every week' },
  { value: 'biweekly', label: 'Every two weeks', every: 'every two weeks' },
  { value: 'monthly', label: 'Monthly', every: 'every month' },
]
export const every = (r: Rhythm) => RHYTHMS.find((x) => x.value === r)!.every

export const ANSWERS: { value: Answer; label: string }[] = [
  { value: 'yes', label: 'Yes' },
  { value: 'partly', label: 'Partly' },
  { value: 'no', label: 'No' },
]
export const answerLabel = (a: Answer) => ANSWERS.find((x) => x.value === a)!.label

/** A calendar date (YYYY-MM-DD) as written, whatever the reader's timezone. */
export const longDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export const checkInDay = (iso: string, timeZone?: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone })

export function pactState(p: { status: PactStatus; result?: Answer | null }) {
  if (p.status === 'completed') return 'Completed'
  if (p.status === 'cancelled') return 'Cancelled'
  if (p.status === 'paused') return 'Paused'
  if (p.status === 'active') return 'Active'
  return p.result === 'partly' ? 'Partly reached' : p.result === 'no' ? 'Not reached' : 'Ended'
}
export const isOpen = (s: PactStatus) => s === 'active' || s === 'paused'
