import { Check, ChevronDown, Hourglass, Image as ImageIcon, Minus, Pause, Play, Plus, Target, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CheckInRow } from '../../components/PactParts'
import { PactShareSheet } from '../../components/PactShareSheet'
import { RetryPanel } from '../../components/RetryPanel'
import { PanelSkeleton } from '../../components/Skeleton'
import { Tabs } from '../../components/Tabs'
import { Button, PageHeader } from '../../components/ui'
import { checkInDay, isOpen, longDate, pactState, RHYTHMS, type PactCheckIn, type PactItem } from '../../data/pacts'
import type { ProofState } from '../../data/types'
import { api, ApiError } from '../../lib/api'
import { cx, plural } from '../../lib/format'
import { gsap, useMotion } from '../../lib/gsap'
import { useApiData } from '../../lib/useApiData'
import { useToast } from '../../toast/context'

type Tab = 'active' | 'paused' | 'ended'

/** The same page as My challenges, for pacts. */
export function MyPacts() {
  const [params, setParams] = useSearchParams()
  const tab = (['paused', 'ended'] as const).find((t) => t === params.get('tab')) ?? 'active'
  const { data, error, refresh } = useApiData<PactItem[]>('/pacts')
  const root = useRef<HTMLDivElement>(null)
  const lists: Record<Tab, PactItem[]> = {
    active: data?.filter((p) => p.status === 'active') ?? [],
    paused: data?.filter((p) => p.status === 'paused') ?? [],
    ended: data?.filter((p) => !isOpen(p.status)) ?? [],
  }
  const list = lists[tab]

  useMotion(
    () => {
      gsap.fromTo('.day-tile:not([data-state="upcoming"])', { scale: 0.5, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.3, stagger: 0.012, ease: 'power1.out', clearProps: 'opacity,visibility,transform' })
    },
    root,
    [tab, Boolean(data)],
  )

  return (
    <div ref={root} className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 lg:px-12 2xl:px-16 sm:py-10">
      <PageHeader
        title="Goal Pacts"
        intro="Your goals, and how each check-in went."
        actions={
          <Button to="/pacts/new">
            <Plus size={18} /> Start a Goal Pact
          </Button>
        }
      />
      <Tabs
        label="Goal Pacts"
        tabs={[
          { id: 'active', label: 'Active', count: data ? lists.active.length : undefined },
          { id: 'paused', label: 'Paused', count: data ? lists.paused.length : undefined },
          { id: 'ended', label: 'Ended', count: data ? lists.ended.length : undefined },
        ]}
        active={tab}
        onChange={(t: Tab) => setParams(t === 'active' ? {} : { tab: t }, { replace: true })}
      />
      {!data ? (
        error ? <RetryPanel className="mt-6" onRetry={refresh} /> : <PanelSkeleton className="mt-6" rows={4} />
      ) : tab === 'ended' ? (
        <Ended items={list} />
      ) : list.length ? (
        <div className="mt-6 space-y-5">
          {list.map((p) => (
            <PactProgress key={p.id} p={p} onChanged={refresh} />
          ))}
        </div>
      ) : tab === 'paused' ? (
        <p className="mt-6 rounded-3xl bg-surface px-6 py-12 text-center text-slate">Nothing is paused. A pact pauses after three missed check-ins in a row.</p>
      ) : (
        <div className="mt-6 rounded-3xl bg-surface px-6 py-14 text-center">
          <h2 className="text-2xl font-bold">You don’t have an active pact</h2>
          <p className="mx-auto mt-2 max-w-md text-slate">Write down a goal, get regular check-ins by email, and ask up to two people to keep you to it. It’s free.</p>
          <Button to="/pacts/new" className="mt-6">
            Start a Goal Pact
          </Button>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------ Check-in dots */

const DOTS = {
  yes: { state: 'verified', label: 'Yes', icon: <Check strokeWidth={3.5} /> },
  partly: { state: 'disputed', label: 'Partly', icon: <Minus strokeWidth={3.5} /> },
  no: { state: 'unavailable', label: 'No', icon: <X strokeWidth={3} /> },
  missed: { state: 'failed', label: 'Missed', icon: <X strokeWidth={3.5} /> },
  waiting: { state: 'pending', label: 'Waiting', icon: null },
  upcoming: { state: 'upcoming', label: 'Upcoming', icon: null },
} satisfies Record<string, { state: ProofState; label: string; icon: ReactNode }>
type Dot = keyof typeof DOTS

const dotOf = (c: PactCheckIn): Dot => c.answer ?? (c.status === 'missed' ? 'missed' : 'waiting')
/** Three rows: a long pact shows its latest check-ins and the next ones. */
const MAX_DOTS = 30

function CheckInGrid({ p }: { p: PactItem }) {
  const past = [...p.checkIns].reverse()
  const sent = past.slice(-(p.upcoming ? MAX_DOTS - Math.min(p.upcoming, 10) : MAX_DOTS))
  const next = Math.min(p.upcoming, MAX_DOTS - sent.length)
  const hidden = past.length - sent.length
  const dots: { key: string; dot: Dot; title: string }[] = [
    ...sent.map((c) => ({ key: c.id, dot: dotOf(c), title: `${checkInDay(c.dueAt, p.timezone)}: ${DOTS[dotOf(c)].label}` })),
    ...Array.from({ length: next }, (_, i) => ({ key: `next-${i}`, dot: 'upcoming' as const, title: 'Upcoming check-in' })),
  ]
  const more = [hidden > 0 && `${hidden} earlier`, p.upcoming > next && `${p.upcoming - next} more to come`].filter(Boolean).join(', ')
  return (
    <div>
      <ol className="grid grid-cols-10 gap-1.5 sm:gap-2" aria-label="Check-ins">
        {dots.map((d) => (
          <li key={d.key} data-state={DOTS[d.dot].state} title={d.title} className="day-tile day-dot">
            {DOTS[d.dot].icon}
            <span className="sr-only">{d.title}</span>
          </li>
        ))}
      </ol>
      {more && <p className="mt-3 text-sm text-slate">{more}</p>}
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-slate">
        {(Object.keys(DOTS) as Dot[]).map((k) => (
          <li key={k} className="inline-flex items-center gap-1.5">
            <span data-state={DOTS[k].state} className="day-dot dot-sm size-4">
              {DOTS[k].icon}
            </span>
            {DOTS[k].label}
          </li>
        ))}
      </ul>
    </div>
  )
}

/* -------------------------------------------------------------------- Card */

function PactProgress({ p, onChanged }: { p: PactItem; onChanged: () => void }) {
  const toast = useToast()
  const [history, setHistory] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [busy, setBusy] = useState(false)
  const paused = p.status === 'paused'
  const due = Boolean(p.answerToken) && !paused
  const missed = p.checkIns.filter((c) => c.status === 'missed').length

  async function resume() {
    setBusy(true)
    try {
      await api(`/pacts/${p.id}/resume`, { method: 'POST' })
      toast({ title: 'Your pact is running again', inbox: false })
      onChanged()
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t resume', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="card-link-host overflow-hidden rounded-3xl bg-surface ring-1 ring-line transition-shadow hover:ring-slate">
      <header className="flex flex-wrap items-start justify-between gap-4 p-5 sm:p-7">
        <div className="min-w-0 max-w-full flex-1 basis-64">
          <div className="flex items-center gap-2 text-sm text-slate">
            <Target size={14} aria-hidden /> Goal Pact, {RHYTHMS.find((r) => r.value === p.rhythm)!.label.toLowerCase()}
          </div>
          <Link to={`/pacts/${p.id}`} className="card-link mt-1 line-clamp-3 text-2xl font-bold break-words hover:text-cobalt sm:text-3xl">
            {p.goal}
          </Link>
        </div>
        <div className="sm:text-right">
          <div className="font-display text-3xl font-bold tabular">
            {p.checkIns.length}
            <span className="text-slate"> / {p.checkIns.length + p.upcoming}</span>
          </div>
          <div className="text-sm text-slate">check-ins so far</div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 border-t border-line p-5 sm:p-7 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <CheckInGrid p={p} />

        <div className="flex flex-col gap-5">
          <div className={cx('flex items-center gap-3 rounded-2xl p-4', due || paused ? 'bg-gold-soft' : 'bg-ground')}>
            {paused ? <Pause size={20} className="shrink-0 text-gold-ink" /> : <Hourglass size={20} className={cx('shrink-0', due ? 'text-gold-ink' : 'text-slate')} />}
            <div className="min-w-0">
              <div className="font-semibold">
                {paused ? 'Paused after three missed check-ins' : due ? 'A check-in is waiting for you' : p.nextCheckInAt ? `Next check-in ${checkInDay(p.nextCheckInAt, p.timezone)}` : 'No check-ins left'}
              </div>
              <div className="text-sm text-slate">{paused ? 'Resume to get emails again.' : due && p.nextCheckInAt ? `Next one ${checkInDay(p.nextCheckInAt, p.timezone)}` : 'By email at 9:00 am'}</div>
            </div>
          </div>

          {due && (
            <Button to={`/pact/check-in?token=${p.answerToken}`} variant="gold" className="w-full">
              Answer check-in
            </Button>
          )}
          {paused && p.daysLeft > 0 && (
            <Button variant="gold" className="w-full" busy={busy} onClick={() => void resume()}>
              <Play size={17} /> Resume
            </Button>
          )}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-4">
            <Stat label="Answered" value={p.answered} />
            <Stat label="Missed" value={missed} />
            <Stat label="Days left" value={p.daysLeft} sub={`Until ${longDate(p.deadline)}`} />
            <Stat label="Partners" value={p.partnerCount} sub={p.partnerCount ? 'Keeping you to it' : 'You can invite two'} />
          </dl>

          <div className="mt-auto flex flex-wrap gap-2">
            <Button to={`/pacts/${p.id}`} size="sm" variant="secondary">
              Open pact
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setSharing(true)}>
              <ImageIcon size={15} /> Share image
            </Button>
          </div>
        </div>
      </div>

      {p.checkIns.length > 0 && (
        <div className="border-t border-line">
          <button type="button" aria-expanded={history} onClick={() => setHistory((v) => !v)} className="flex w-full items-center justify-between px-5 py-4 text-left text-[15px] font-semibold sm:px-7">
            Check-in history
            <ChevronDown size={18} className={cx('transition-transform', history && 'rotate-180')} />
          </button>
          {history && (
            <ul className="divide-y divide-line border-t border-line">
              {p.checkIns.map((c) => (
                <CheckInRow key={c.id} c={c} timezone={p.timezone} />
              ))}
            </ul>
          )}
        </div>
      )}
      {sharing && <PactShareSheet goal={p.goal} deadline={p.deadline} onClose={() => setSharing(false)} />}
    </article>
  )
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div>
      <dt className="text-sm text-slate">{label}</dt>
      <dd className="font-display text-2xl font-semibold tabular">{value}</dd>
      {sub && <dd className="text-sm text-slate">{sub}</dd>}
    </div>
  )
}

function Ended({ items }: { items: PactItem[] }) {
  if (!items.length) return <p className="mt-6 rounded-3xl bg-surface px-6 py-12 text-center text-slate">Pacts that have finished show up here, with how they went.</p>
  return (
    <ul className="mt-6 divide-y divide-line overflow-hidden rounded-3xl bg-surface">
      {items.map((p) => (
        <li key={p.id}>
          <Link to={`/pacts/${p.id}`} className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-ground sm:px-7">
            <span className={cx('grid size-10 shrink-0 place-items-center rounded-xl', p.status === 'completed' ? 'bg-gold-soft text-gold-ink' : 'bg-tile text-slate')}>
              <Target size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 font-semibold break-words">{p.goal}</span>
              <span className="block text-sm text-slate">
                Deadline {longDate(p.deadline)}, {plural(p.answered, 'check-in')} answered
              </span>
            </span>
            <span className={cx('text-sm font-semibold', p.status === 'completed' ? 'text-calm' : 'text-slate')}>{pactState(p)}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
