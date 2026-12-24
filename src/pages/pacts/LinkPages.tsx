import { Check, Heart, Megaphone } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { CheckInRow } from '../../components/PactParts'
import { RetryPanel } from '../../components/RetryPanel'
import { PanelSkeleton } from '../../components/Skeleton'
import { Button, Panel } from '../../components/ui'
import { answerLabel, ANSWERS, every, longDate, pactState, type Answer, type CheckInPage, type PartnerPage, type Reaction } from '../../data/pacts'
import { api, ApiError } from '../../lib/api'
import { cx, plural } from '../../lib/format'
import { inputClass } from '../../lib/styles'
import { useApiData } from '../../lib/useApiData'
import { useToast } from '../../toast/context'

// Pages opened from a Goal Pact email, with no sign-in. Opening one must never save anything: email
// scanners open links on their own. Only a button press sends a request that changes something.

const Frame = ({ children }: { children: ReactNode }) => <div className="mx-auto w-full max-w-xl px-4 py-8 sm:py-14">{children}</div>

function Closed({ title, text }: { title: string; text: string }) {
  return (
    <Frame>
      <Panel className="text-center">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-3 text-slate">{text}</p>
        <Button to="/" variant="secondary" className="mt-6">
          Go to Stake-Sync
        </Button>
      </Panel>
    </Frame>
  )
}

/** Loads the page behind a link; says so plainly when the link has stopped working. */
function useLink<T>(kind: 'check-in' | 'partner') {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const src = useApiData<T>(token ? `/pact-links/${kind}?token=${encodeURIComponent(token)}` : null)
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  async function send<R>(path: string, body: object = {}): Promise<{ ok: boolean; data?: R }> {
    if (busy) return { ok: false }
    setBusy(true)
    try {
      return { ok: true, data: await api<R>(`/pact-links/${path}`, { method: 'POST', body: { token, ...body } }) }
    } catch (err) {
      toast({ tone: 'error', title: 'That didn’t work', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
      return { ok: false }
    } finally {
      setBusy(false)
    }
  }

  const fallback =
    !token || src.status === 410 || src.status === 400 ? (
      <Closed title="This link has closed" text={src.status === 410 ? src.error : 'Open it again from the email we sent you.'} />
    ) : src.error ? (
      <Frame>
        <RetryPanel onRetry={src.refresh} />
      </Frame>
    ) : (
      <Frame>
        <PanelSkeleton rows={4} />
      </Frame>
    )
  return { ...src, params, busy, send, fallback }
}

// ---------- the owner answers ----------

export function CheckInAnswer() {
  const { data: c, setData, params, busy, send, fallback } = useLink<CheckInPage>('check-in')
  const asked = params.get('answer')
  const [answer, setAnswer] = useState<Answer | null>(ANSWERS.find((a) => a.value === asked)?.value ?? null)
  const [note, setNote] = useState('')
  if (!c) return fallback

  if (c.status === 'answered') {
    return (
      <Frame>
        <Panel className="text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-cobalt-soft text-cobalt-deep">
            <Check size={24} strokeWidth={3} />
          </span>
          <h1 className="mt-4 text-3xl font-bold">{c.pactStatus === 'completed' ? 'You did it!' : 'Answer saved'}</h1>
          <p className="mt-3 break-words text-slate">
            You answered {answerLabel(c.answer!)} for “{c.goal}”.{c.partners > 0 && c.pactStatus !== 'paused' && ` We’ve told your ${c.partners === 1 ? 'partner' : 'partners'}.`}
          </p>
          <Button to={c.isFinal ? '/pacts/new' : '/pacts'} variant="secondary" className="mt-6">
            {c.isFinal ? 'Start a new pact' : 'See my pacts'}
          </Button>
        </Panel>
      </Frame>
    )
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!answer) return
    const r = await send<CheckInPage>('check-in', { answer, ...(note.trim() ? { note } : {}) })
    if (r.ok) setData(() => r.data!)
  }

  return (
    <Frame>
      <Panel>
        <form onSubmit={submit}>
          <p className="text-slate">{c.isFinal ? 'Today’s the day' : c.daysLeft ? `${plural(c.daysLeft, 'day')} left` : 'Check-in'}</p>
          <h1 className="mt-1 text-3xl font-bold">{c.isFinal ? 'Did you do it?' : 'Did you keep to it since your last check-in?'}</h1>
          <p className="mt-3 text-lg break-words">“{c.goal}”</p>
          {c.status === 'missed' && <p className="mt-3 text-sm text-slate">This one was marked missed. You can still answer, and it’ll show as late.</p>}
          <fieldset className="mt-6">
            <legend className="sr-only">Your answer</legend>
            <div className="grid grid-cols-3 gap-2">
              {ANSWERS.map((a) => (
                <label
                  key={a.value}
                  className={cx(
                    'flex h-14 cursor-pointer items-center justify-center rounded-xl font-semibold ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cobalt',
                    answer === a.value ? 'bg-cobalt-soft text-cobalt-deep ring-2 ring-cobalt' : 'bg-surface ring-1 ring-line hover:ring-slate',
                  )}
                >
                  <input type="radio" name="answer" className="sr-only" checked={answer === a.value} onChange={() => setAnswer(a.value)} />
                  {a.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-5 block">
            <span className="text-sm font-semibold">Add a note (optional)</span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} className={cx(inputClass, 'mt-2 resize-y')} />
          </label>
          {c.partners > 0 && c.pactStatus !== 'paused' && <p className="mt-2 text-sm text-slate">Your {c.partners === 1 ? 'partner' : 'partners'} will see your answer and note.</p>}
          <Button type="submit" size="lg" busy={busy} disabled={!answer} className="mt-6 w-full">
            Submit
          </Button>
        </form>
      </Panel>
    </Frame>
  )
}

// ---------- a partner's invite, and their page once they accept ----------

export function PartnerLink() {
  const link = useLink<PartnerPage>('partner')
  const { data: p, setData, params, busy, send, fallback } = link
  const [name, setName] = useState('')
  const [gone, setGone] = useState<'left' | 'blocked' | null>(null)
  const [asking, setAsking] = useState<'leave' | 'block' | null>(() => (['leave', 'block'] as const).find((x) => x === params.get('do')) ?? null)

  if (gone === 'left') return <Closed title="You’ve left the pact" text="You won’t get any more emails about it." />
  if (gone === 'blocked') return <Closed title="Invites blocked" text="Nobody can send a Goal Pact invite to your address any more." />
  if (!p) return fallback

  const block = (
    <Confirm
      title="Block all future invites?"
      text="Nobody on Stake-Sync will be able to invite this email address to a pact."
      action="Block invites"
      busy={busy}
      onBack={() => setAsking(null)}
      onConfirm={() => void send('partner/block').then((r) => r.ok && setGone('blocked'))}
    />
  )

  if (p.status !== 'accepted') {
    if (asking === 'block') return block
    const open = p.status === 'invited'
    const accept = async (e: FormEvent) => {
      e.preventDefault()
      const r = await send<PartnerPage>('partner/accept', { name })
      if (r.ok) setData(() => r.data!)
    }
    return (
      <Frame>
        <Panel>
          {open ? (
            <form onSubmit={accept}>
              <h1 className="text-3xl font-bold break-words">{p.ownerName} wants you to keep them accountable</h1>
              <p className="mt-5 text-slate">Their goal, by {longDate(p.deadline!)}:</p>
              <p className="mt-1 text-xl font-semibold break-words">“{p.goal}”</p>
              <div className="mt-6 rounded-2xl bg-ground p-4 text-[15px]">
                <p className="font-semibold">What you’ll get by email</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-slate">
                  <li>Their answer when they check in, {every(p.rhythm!)}</li>
                  <li>A heads-up if they miss one</li>
                  <li>Any change to the goal, and the result at the end</li>
                </ul>
                <p className="mt-2 text-slate">You can leave at any time. No account needed.</p>
              </div>
              <label className="mt-6 block">
                <span className="text-sm font-semibold">Your name</span>
                <span className="mt-0.5 block text-sm text-slate">So {p.ownerName} knows who’s cheering.</span>
                <input value={name} onChange={(e) => setName(e.target.value)} required pattern=".*\S.*" maxLength={80} autoComplete="name" className={cx(inputClass, 'mt-2')} />
              </label>
              <div className="mt-6 grid grid-cols-2 gap-2">
                <Button variant="secondary" size="lg" disabled={busy} onClick={() => void send<PartnerPage>('partner/decline').then((r) => r.ok && setData(() => r.data!))}>
                  Decline
                </Button>
                <Button type="submit" size="lg" busy={busy}>
                  Accept
                </Button>
              </div>
            </form>
          ) : (
            <>
              <h1 className="text-3xl font-bold">{p.status === 'declined' ? 'Invite declined' : 'This invite has expired'}</h1>
              <p className="mt-3 break-words text-slate">{p.status === 'declined' ? 'You won’t get any emails about this pact.' : `Ask ${p.ownerName} to send you a new one.`}</p>
            </>
          )}
          <button type="button" onClick={() => setAsking('block')} className="mt-6 text-sm font-semibold text-slate underline hover:text-ink">
            Block future invites to my email
          </button>
        </Panel>
      </Frame>
    )
  }

  if (asking === 'leave') {
    return (
      <Confirm
        title="Leave this pact?"
        text={`You’ll stop getting emails about ${p.ownerName}’s goal, and this link will stop working.`}
        action="Leave"
        busy={busy}
        onBack={() => setAsking(null)}
        onConfirm={() => void send('partner/leave').then((r) => r.ok && setGone('left'))}
      />
    )
  }

  const react = (checkInId: string, type: Reaction) => void send<PartnerPage>('partner/react', { checkInId, type }).then((r) => r.ok && setData(() => r.data!))
  const running = p.pactStatus === 'active' || p.pactStatus === 'paused'
  const focus = params.get('checkIn')
  return (
    <Frame>
      <p className="break-words text-slate">You’re {p.ownerName}’s accountability partner</p>
      <h1 className={cx('mt-1 font-bold break-words', p.goal!.length > 200 ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-4xl')}>{p.goal}</h1>
      <p className="mt-3 text-slate">
        {running ? `${p.daysLeft ? `${plural(p.daysLeft, 'day')} left` : 'Ends today'}, by ${longDate(p.deadline!)}` : pactState({ status: p.pactStatus!, result: p.result })}
        {p.pactStatus === 'paused' && '. Paused for now'}
      </p>
      <Panel flush className="mt-6 overflow-hidden">
        <h2 className="px-5 pt-5 pb-4 text-2xl font-bold sm:px-7">Their answers</h2>
        {p.checkIns!.length ? (
          <ul className="divide-y divide-line border-t border-line">
            {p.checkIns!.map((c) => (
              <CheckInRow key={c.id} c={c} highlight={c.id === focus}>
                {c.reaction ? (
                  <p className="mt-3 text-sm font-semibold text-slate">You sent a {c.reaction}</p>
                ) : (
                  p.pactStatus !== 'cancelled' && (
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => react(c.id, 'cheer')}>
                        <Heart size={15} className="text-miss" /> Cheer
                      </Button>
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => react(c.id, 'nudge')}>
                        <Megaphone size={15} className="text-gold-ink" /> Nudge
                      </Button>
                    </div>
                  )
                )}
              </CheckInRow>
            ))}
          </ul>
        ) : (
          <p className="px-5 pb-6 text-slate sm:px-7">Nothing yet. We’ll email you after their next check-in.</p>
        )}
      </Panel>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Button to="/pacts/new" variant="ghost">
          Start your own pact
        </Button>
        <Button variant="ghost" className="text-miss!" onClick={() => setAsking('leave')}>
          Leave pact
        </Button>
      </div>
    </Frame>
  )
}

function Confirm({ title, text, action, busy, onBack, onConfirm }: { title: string; text: string; action: string; busy: boolean; onBack: () => void; onConfirm: () => void }) {
  return (
    <Frame>
      <Panel>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-3 break-words text-slate">{text}</p>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <Button variant="secondary" size="lg" onClick={onBack}>
            Go back
          </Button>
          <Button variant="danger" size="lg" busy={busy} onClick={onConfirm}>
            {action}
          </Button>
        </div>
      </Panel>
    </Frame>
  )
}
