import { Check, Hourglass, Minus, Target, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { answerLabel, checkInDay, pactState, type Answer, type PactCheckIn, type PactItem } from '../data/pacts'
import { cx, plural } from '../lib/format'
import { Tag } from './ui'

const chips: Record<Answer | 'missed' | 'waiting', { className: string; icon: ReactNode }> = {
  yes: { className: 'bg-cobalt-soft text-cobalt-deep', icon: <Check size={13} strokeWidth={3} /> },
  partly: { className: 'bg-gold-soft text-gold-ink', icon: <Minus size={13} strokeWidth={3} /> },
  no: { className: 'bg-tile text-slate', icon: <X size={13} strokeWidth={3} /> },
  missed: { className: 'bg-miss-soft text-[oklch(45%_0.17_23)]', icon: <X size={13} strokeWidth={3} /> },
  waiting: { className: 'bg-tile text-slate', icon: <Hourglass size={13} strokeWidth={2.5} /> },
}

function AnswerChip({ c }: { c: PactCheckIn }) {
  const chip = chips[c.answer ?? (c.status === 'missed' ? 'missed' : 'waiting')]
  return (
    <span className={cx('inline-flex h-6 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold', chip.className)}>
      {chip.icon}
      {c.answer ? answerLabel(c.answer) : c.status === 'missed' ? 'Missed' : 'Waiting for an answer'}
    </span>
  )
}

/** One check-in in a history list: the day, the answer, the note, then whatever the page adds. */
export function CheckInRow({ c, timezone, children, highlight }: { c: PactCheckIn; timezone?: string; children?: ReactNode; highlight?: boolean }) {
  return (
    <li className={cx('px-5 py-4 sm:px-7', highlight && 'bg-ground')}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="font-semibold">
          {checkInDay(c.dueAt, timezone)}
          {c.isFinal && <span className="font-normal text-slate"> · Final check-in</span>}
          {c.isLate && <span className="font-normal text-slate"> · Late</span>}
        </span>
        <AnswerChip c={c} />
      </div>
      {c.note && <p className="mt-2 text-[15px] break-words whitespace-pre-line text-slate">{c.note}</p>}
      {children}
    </li>
  )
}

/** A pact as a card in a list. */
export function PactCard({ p }: { p: PactItem }) {
  const running = p.status === 'active'
  return (
    <article className="card-link-host flex h-full flex-col rounded-3xl bg-surface p-5 ring-1 ring-line transition-shadow hover:ring-slate sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-sm text-slate">
          <Target size={15} aria-hidden /> Goal Pact
        </span>
        <Tag tone={p.answerToken && running ? 'gold' : p.status === 'completed' ? 'cobalt' : 'plain'}>{p.answerToken && running ? 'Check-in due' : pactState(p)}</Tag>
      </div>
      <Link to={`/pacts/${p.id}`} className="card-link mt-2 line-clamp-3 text-xl font-bold break-words hover:text-cobalt">
        {p.goal}
      </Link>
      <p className="mt-auto pt-3 text-sm text-slate">
        {running ? `${p.daysLeft ? `${plural(p.daysLeft, 'day')} left` : 'Ends today'}. ` : ''}
        {plural(p.answered, 'check-in')} answered{p.partnerCount ? `, ${plural(p.partnerCount, 'partner')}` : ''}
      </p>
      {running && p.nextCheckInAt && <p className="text-sm text-slate">Next check-in {checkInDay(p.nextCheckInAt, p.timezone)}</p>}
    </article>
  )
}
