import { Heart, Image as ImageIcon, Megaphone, Pencil, Play, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { PactFields, usePactPreview, type PactDraft } from '../../components/PactForm'
import { CheckInRow } from '../../components/PactParts'
import { PactShareSheet } from '../../components/PactShareSheet'
import { RetryPanel } from '../../components/RetryPanel'
import { Sheet } from '../../components/Sheet'
import { DetailPageSkeleton } from '../../components/Skeleton'
import { Button, Fact, Panel, Tag, Toggle } from '../../components/ui'
import { checkInDay, isOpen, longDate, pactState, RHYTHMS, type PactDetail, type PartnerStatus } from '../../data/pacts'
import { api, ApiError } from '../../lib/api'
import { cx } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { useApiData } from '../../lib/useApiData'
import { useToast } from '../../toast/context'

const PARTNER: Record<PartnerStatus, string> = { invited: 'Invited', accepted: 'Partner', declined: 'Declined', expired: 'Invite expired', left: 'Left', removed: 'Removed' }

export function PactPage() {
  const { id = '' } = useParams()
  const src = useApiData<PactDetail>(`/pacts/${encodeURIComponent(id)}`)
  if (src.data) return <Loaded p={src.data} setPact={(p) => src.setData(() => p)} />
  if (src.status === 404 || src.status === 400) {
    return (
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-3xl font-bold">We couldn’t find that pact</h1>
        <Button to="/pacts" className="mt-8">
          See my pacts
        </Button>
      </div>
    )
  }
  return src.error ? (
    <div className="mx-auto max-w-xl px-4 py-24">
      <RetryPanel onRetry={src.refresh} />
    </div>
  ) : (
    <DetailPageSkeleton />
  )
}

function Loaded({ p, setPact }: { p: PactDetail; setPact: (p: PactDetail) => void }) {
  const toast = useToast()
  const [sheet, setSheet] = useState<'edit' | 'cancel' | 'partner' | 'share' | null>(null)
  const [busy, setBusy] = useState(false)
  const open = isOpen(p.status)
  const places = p.partners.filter((x) => x.status === 'invited' || x.status === 'accepted').length

  /** Runs a change and shows the pact as the server now has it. */
  async function run(path: string, opts: { method: string; body?: unknown }, done: string) {
    if (busy) return false
    setBusy(true)
    try {
      setPact(await api<PactDetail>(`/pacts/${p.id}${path}`, opts))
      toast({ title: done, inbox: false })
      return true
    } catch (err) {
      toast({ tone: 'error', title: 'That didn’t work', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
      return false
    } finally {
      setBusy(false)
    }
  }

  function show(on: boolean) {
    setPact({ ...p, showOnProfile: on })
    api(`/pacts/${p.id}/profile`, { method: 'POST', body: { show: on } }).catch((err) => {
      setPact({ ...p, showOnProfile: !on })
      toast({ tone: 'error', title: 'Setting not saved', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
    })
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-12 2xl:px-16">
      <header>
        <Tag tone={p.status === 'completed' ? 'cobalt' : p.status === 'paused' ? 'gold' : 'plain'}>{pactState(p)}</Tag>
        <h1 className={cx('mt-1 font-bold break-words', p.goal.length > 200 ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-5xl')}>{p.goal}</h1>
        {p.reason && <p className="mt-3 max-w-2xl text-lg break-words whitespace-pre-line text-slate">{p.reason}</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          {p.status === 'paused' && p.daysLeft > 0 && (
            <Button busy={busy} onClick={() => void run('/resume', { method: 'POST' }, 'Your pact is running again')}>
              <Play size={17} /> Resume
            </Button>
          )}
          {p.answerToken && (
            <Button variant={p.status === 'paused' ? 'secondary' : 'primary'} to={`/pact/check-in?token=${p.answerToken}`}>
              Answer check-in
            </Button>
          )}
          {p.canEdit && (
            <Button variant="secondary" onClick={() => setSheet('edit')}>
              <Pencil size={16} /> Edit
            </Button>
          )}
          {p.status !== 'cancelled' && (
            <Button variant="secondary" onClick={() => setSheet('share')}>
              <ImageIcon size={16} /> Share image
            </Button>
          )}
          {open ? (
            <Button variant="ghost" className="text-miss!" onClick={() => setSheet('cancel')}>
              Cancel pact
            </Button>
          ) : (
            <Button variant="secondary" to="/pacts/new">
              Start a new pact
            </Button>
          )}
        </div>
      </header>

      {p.status === 'paused' && (
        <p className="mt-6 rounded-2xl bg-gold-soft p-4 text-[15px] text-gold-ink">You missed three check-ins in a row, so we stopped the emails. Resume whenever you’re ready.</p>
      )}

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Panel flush className="order-2 overflow-hidden lg:order-1">
          <h2 className="px-5 pt-5 pb-4 text-2xl font-bold sm:px-7 sm:pt-7">Your answers</h2>
          {p.checkIns.length ? (
            <ul className="divide-y divide-line border-t border-line">
              {p.checkIns.map((c) => (
                <CheckInRow key={c.id} c={c} timezone={p.timezone}>
                  {c.reactions.map((r, i) => (
                    <p key={i} className="mt-2 flex items-center gap-1.5 text-sm font-semibold break-words">
                      {r.type === 'cheer' ? <Heart size={15} className="shrink-0 text-miss" aria-hidden /> : <Megaphone size={15} className="shrink-0 text-gold-ink" aria-hidden />}
                      {r.name} sent a {r.type}
                    </p>
                  ))}
                </CheckInRow>
              ))}
            </ul>
          ) : (
            <p className="px-5 pb-6 text-slate sm:px-7">{p.nextCheckInAt ? `Your first check-in arrives ${checkInDay(p.nextCheckInAt, p.timezone)} at 9:00 am.` : 'No check-ins went out.'}</p>
          )}
        </Panel>

        <div className="order-1 space-y-5 lg:order-2">
          <Panel>
            <dl className="grid grid-cols-2 gap-5">
              {open && <Fact label="Days left" value={p.daysLeft} />}
              <Fact label="Deadline" value={longDate(p.deadline)} />
              {p.status === 'active' && <Fact label="Next check-in" value={p.nextCheckInAt ? checkInDay(p.nextCheckInAt, p.timezone) : 'None left'} />}
              <Fact label="Check-ins" value={RHYTHMS.find((r) => r.value === p.rhythm)!.label} />
            </dl>
            {p.status === 'completed' && (
              <div className="mt-6 flex items-center justify-between gap-4 border-t border-line pt-5">
                <div>
                  <div className="font-semibold">Show on my profile</div>
                  <div className="text-sm text-slate">Labelled “Self-reported”. It doesn’t change your score.</div>
                </div>
                <Toggle label="Show on my profile" checked={p.showOnProfile} onChange={show} />
              </div>
            )}
          </Panel>

          <Panel>
            <h2 className="text-2xl font-bold">Partners</h2>
            {p.partners.length === 0 && <p className="mt-2 text-slate">Nobody yet. You get the same check-ins and reminders on your own.</p>}
            <ul className="mt-2 divide-y divide-line">
              {p.partners.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{x.name ?? x.email}</div>
                    <div className="truncate text-sm text-slate">
                      {PARTNER[x.status]}
                      {x.name && `, ${x.email}`}
                    </div>
                  </div>
                  {open && (x.status === 'invited' || x.status === 'accepted') && (
                    <Button size="sm" variant="ghost" disabled={busy} aria-label={`Remove ${x.name ?? x.email}`} onClick={() => void run(`/partners/${x.id}`, { method: 'DELETE' }, 'Partner removed')}>
                      Remove
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {open && places < 2 && (
              <Button variant="secondary" className="mt-4 w-full" onClick={() => setSheet('partner')}>
                <UserPlus size={17} /> Invite a partner
              </Button>
            )}
          </Panel>
        </div>
      </div>

      {sheet === 'share' && <PactShareSheet goal={p.goal} deadline={p.deadline} onClose={() => setSheet(null)} />}
      {sheet === 'edit' && <EditSheet p={p} busy={busy} onClose={() => setSheet(null)} onSave={(body) => run('', { method: 'PATCH', body }, 'Changes saved')} />}
      {sheet === 'partner' && <PartnerSheet busy={busy} onClose={() => setSheet(null)} onSend={(email) => run('/partners', { method: 'POST', body: { email } }, 'Invite sent')} />}
      {sheet === 'cancel' && (
        <Sheet title="Cancel this pact?" onClose={() => setSheet(null)}>
          <p className="text-slate">The check-ins stop and it can’t be restarted. Your answers stay here.</p>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <Button variant="secondary" onClick={() => setSheet(null)}>
              Keep it
            </Button>
            <Button variant="danger" busy={busy} onClick={() => void run('/cancel', { method: 'POST' }, 'Pact cancelled').then((ok) => ok && setSheet(null))}>
              Cancel pact
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

function EditSheet({ p, busy, onClose, onSave }: { p: PactDetail; busy: boolean; onClose: () => void; onSave: (body: Partial<PactDraft>) => Promise<boolean> }) {
  const [d, setDraft] = useState<PactDraft>({ goal: p.goal, reason: p.reason ?? '', rhythm: p.rhythm, deadline: p.deadline })
  const { limits } = usePactPreview(d, p.timezone)
  const moved = d.rhythm !== p.rhythm || d.deadline !== p.deadline

  async function submit(e: FormEvent) {
    e.preventDefault()
    // Untouched dates aren't sent, so a pact close to its deadline can still have its wording changed.
    if (await onSave({ goal: d.goal, reason: d.reason, ...(moved ? { rhythm: d.rhythm, deadline: d.deadline } : {}) })) onClose()
  }

  return (
    <Sheet title="Edit your pact" onClose={onClose}>
      <form onSubmit={submit} className="pt-2">
        <PactFields d={d} set={(c) => setDraft((x) => ({ ...x, ...c }))} limits={moved ? limits : limits && { ...limits, minDeadline: p.deadline < limits.minDeadline ? p.deadline : limits.minDeadline }} />
        {p.partners.some((x) => x.status === 'accepted') && <p className="mt-5 text-sm text-slate">We’ll email your partners if the goal, rhythm or deadline changes.</p>}
        <Submit busy={busy}>Save changes</Submit>
      </form>
    </Sheet>
  )
}

function PartnerSheet({ busy, onClose, onSend }: { busy: boolean; onClose: () => void; onSend: (email: string) => Promise<boolean> }) {
  const [email, setEmail] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (await onSend(email.trim())) onClose()
  }
  return (
    <Sheet title="Invite a partner" onClose={onClose}>
      <form onSubmit={submit}>
        <p className="text-slate">Your partners will see your goal, answers and notes. We’ll tell them if you miss a check-in.</p>
        <label className="mt-5 block">
          <span className="text-sm font-semibold">Their email</span>
          <input type="email" required maxLength={320} value={email} onChange={(e) => setEmail(e.target.value)} className={`mt-2 ${inputClass}`} />
        </label>
        <Submit busy={busy}>Send invite</Submit>
      </form>
    </Sheet>
  )
}

function Submit({ busy, children }: { busy: boolean; children: string }) {
  return (
    <Button type="submit" busy={busy} className="mt-6 w-full">
      {children}
    </Button>
  )
}
