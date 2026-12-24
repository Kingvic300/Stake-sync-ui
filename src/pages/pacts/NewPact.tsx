import { BookOpen, Briefcase, Code, Dumbbell, Footprints, Languages, PenLine, PiggyBank, Target, type LucideIcon } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/context'
import { GoalFields, RhythmFields, usePactPreview, type PactDraft } from '../../components/PactForm'
import { Button, Fact, Field } from '../../components/ui'
import { checkInDay, longDate, RHYTHMS, type PactDetail, type PactPreview } from '../../data/pacts'
import { api, ApiError } from '../../lib/api'
import { cx, plural } from '../../lib/format'
import { prefersMotion } from '../../lib/gsap'
import { inputClass } from '../../lib/styles'
import { useToast } from '../../toast/context'

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
const steps = ['Goal', 'Check-ins', 'Partners', 'Review'] as const
type Step = (typeof steps)[number]

const IDEAS: { icon: LucideIcon; goal: string }[] = [
  { icon: Code, goal: 'Solve one LeetCode problem a day' },
  { icon: BookOpen, goal: 'Read 12 books this year' },
  { icon: Dumbbell, goal: 'Go to the gym three times a week' },
  { icon: Footprints, goal: 'Run my first 10k' },
  { icon: Languages, goal: 'Hold a 10-minute chat in a new language' },
  { icon: PenLine, goal: 'Publish one article every week' },
  { icon: Briefcase, goal: 'Launch my side project' },
  { icon: PiggyBank, goal: 'Save a set amount every month' },
]

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

/** Same layout as Create a challenge: steps, one panel, a live preview beside it. */
export function NewPact() {
  const { session } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('Goal')
  const [d, setDraft] = useState<PactDraft>({ goal: '', reason: '', rhythm: 'weekly', deadline: '' })
  const [partners, setPartners] = useState(['', ''])
  const [busy, setBusy] = useState(false)
  const { limits, dates } = usePactPreview(d, timezone)
  const set = (change: Partial<PactDraft>) => setDraft((x) => ({ ...x, ...change }))

  const i = steps.indexOf(step)
  const emails = partners.map((p) => p.trim().toLowerCase()).filter(Boolean)
  /** What's still missing on each step; empty when it's done. */
  const why: Record<Step, string> = {
    Goal: d.goal.trim() ? '' : 'Write your goal.',
    'Check-ins': !d.deadline ? 'Pick a deadline.' : limits && (d.deadline < limits.minDeadline || d.deadline > limits.maxDeadline) ? 'Pick a different deadline.' : '',
    Partners: emails.some((e) => !isEmail(e))
      ? 'Check the email address.'
      : emails.includes((session?.email ?? '').toLowerCase())
        ? 'You can’t be your own partner.'
        : new Set(emails).size < emails.length
          ? 'Use two different addresses.'
          : '',
    Review: '',
  }

  function go(n: number) {
    setStep(steps[n])
    window.scrollTo({ top: 0, behavior: prefersMotion() ? 'smooth' : 'auto' })
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    // The footer already says what's missing.
    if (why[step]) return
    if (step !== 'Review') return go(i + 1)
    setBusy(true)
    try {
      const p = await api<PactDetail>('/pacts', { method: 'POST', body: { goal: d.goal, reason: d.reason, rhythm: d.rhythm, deadline: d.deadline, timezone, partners: emails } })
      toast({ title: 'Your pact has started', body: emails.length ? 'We’ve emailed your partners.' : undefined, inbox: false })
      navigate(`/pacts/${p.id}`, { replace: true })
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t start your pact', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-[120rem] px-4 py-8 sm:px-6 sm:py-10 lg:px-12 2xl:px-16">
      <h1 className="text-4xl font-bold sm:text-5xl">Start a Goal Pact</h1>
      <p className="mt-2 text-lg text-slate">Write down a goal and we’ll email you to ask how it’s going, until your deadline. It’s free, with no credits needed.</p>

      <ol className="mt-8 flex gap-1" aria-label="Steps">
        {steps.map((s, n) => (
          <li key={s} className="min-w-0 flex-1">
            <button type="button" onClick={() => n < i && go(n)} disabled={n > i} aria-current={n === i ? 'step' : undefined} className="w-full text-left disabled:cursor-default">
              <span className={cx('block h-1 rounded-full', n <= i ? 'bg-cobalt' : 'bg-tile')} />
              <span className={cx('mt-2 block text-sm font-semibold', n === i ? 'text-ink' : n < i ? 'text-cobalt' : 'text-slate')}>
                <span className="tabular max-[419px]:hidden">{n + 1}. </span>
                {s}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <form onSubmit={submit} noValidate className="flex flex-col rounded-3xl bg-surface p-5 sm:p-8 lg:min-h-[34rem]">
          <div className="flex-1">
            {step === 'Goal' && (
              <>
                <Head title="Your goal" intro="Say what you’ll do and why it matters to you." />
                <p className="mt-6 text-sm font-semibold">
                  Start from an idea <span className="font-normal text-slate">(optional)</span>
                </p>
                <div className="mt-2 mb-6 grid gap-2 sm:grid-cols-2 min-[1700px]:grid-cols-4">
                  {IDEAS.map(({ icon: Icon, goal }) => (
                    <button
                      key={goal}
                      type="button"
                      aria-pressed={d.goal === goal}
                      onClick={() => set({ goal })}
                      className={cx(
                        'flex items-center gap-3 rounded-2xl p-3 text-left text-[15px] font-semibold ring-inset',
                        d.goal === goal ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'ring-1 ring-line hover:ring-slate',
                      )}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ground text-cobalt">
                        <Icon size={19} />
                      </span>
                      {goal}
                    </button>
                  ))}
                </div>
                <GoalFields d={d} set={set} />
              </>
            )}
            {step === 'Check-ins' && (
              <>
                <Head title="Check-ins" intro="We email you at 9:00 am and you answer Yes, Partly or No. The last one is on your deadline." />
                <div className="mt-6">
                  <RhythmFields d={d} set={set} limits={limits} />
                </div>
              </>
            )}
            {step === 'Partners' && (
              <>
                <Head title="Accountability partners" intro="Invite up to two people, or skip this. They don’t need an account." />
                <p className="mt-6 rounded-2xl bg-gold-soft p-4 text-[15px] font-semibold text-gold-ink">Your partners will see your goal, answers and notes. We’ll tell them if you miss a check-in.</p>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {partners.map((email, n) => (
                    <Field key={n} label={`Partner ${n + 1} email (optional)`}>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setPartners((x) => x.map((v, j) => (j === n ? e.target.value : v)))}
                        maxLength={320}
                        autoComplete="off"
                        placeholder="friend@email.com"
                        className={inputClass}
                      />
                    </Field>
                  ))}
                </div>
              </>
            )}
            {step === 'Review' && (
              <>
                <Head title="Review" intro="Check it over. You can edit or cancel any time after you start." />
                <p className={cx('mt-6 font-bold break-words', d.goal.length > 200 ? 'text-lg' : 'text-2xl')}>{d.goal}</p>
                {d.reason.trim() && <p className="mt-2 break-words whitespace-pre-line text-slate">{d.reason}</p>}
                <dl className="mt-6 grid gap-5 border-t border-line pt-6 sm:grid-cols-3">
                  <Fact label="Check-ins" value={RHYTHMS.find((r) => r.value === d.rhythm)!.label} />
                  <Fact label="Deadline" value={longDate(d.deadline)} />
                  <Fact label="Partners" value={<span className="break-all">{emails.length ? emails.join(', ') : 'None'}</span>} />
                </dl>
                <p className="mt-6 rounded-2xl bg-ground p-4 text-[15px] break-words text-slate">
                  We’ll email {session?.email || 'you'} at 9:00 am ({timezone.replace(/_/g, ' ')}). These check-ins arrive even if you’ve turned other emails off.
                </p>
              </>
            )}
          </div>
          <div className="sticky bottom-16 z-10 -mx-5 mt-10 -mb-5 flex items-center justify-between gap-3 rounded-b-3xl border-t border-line bg-surface px-5 py-4 sm:-mx-8 sm:-mb-8 sm:px-8 md:bottom-0">
            <Button variant="ghost" onClick={() => go(i - 1)} disabled={i === 0}>
              Back
            </Button>
            <p role="status" className="min-w-0 flex-1 text-right text-sm text-slate">
              {why[step]}
            </p>
            <Button type="submit" busy={busy} className={cx(why[step] && 'opacity-60')}>
              {step === 'Review' ? 'Start my pact' : step === 'Partners' && !emails.length ? 'Skip' : 'Continue'}
            </Button>
          </div>
        </form>
        <Preview d={d} dates={dates} partners={emails.length} />
      </div>
    </div>
  )
}

function Head({ title, intro }: { title: string; intro: string }) {
  return (
    <>
      <h2 className="text-2xl font-bold">{title}</h2>
      <p className="mt-1 text-slate">{intro}</p>
    </>
  )
}

const SHOWN = 6

function Preview({ d, dates, partners }: { d: PactDraft; dates: PactPreview['dates']; partners: number }) {
  // The final check-in always shows, however many come before it.
  const shown = dates.length > SHOWN ? [...dates.slice(0, SHOWN - 1), dates[dates.length - 1]] : dates
  return (
    <aside className="lg:sticky lg:top-24 lg:self-start">
      <h2 className="text-sm font-semibold text-slate">Preview</h2>
      <div className="mt-3 rounded-3xl bg-surface p-5">
        <span className="inline-flex items-center gap-1.5 text-sm text-slate">
          <Target size={15} aria-hidden /> Goal Pact
        </span>
        <p className={cx('mt-1 line-clamp-6 text-xl font-bold break-words', !d.goal.trim() && 'text-slate')}>{d.goal.trim() || 'Your goal'}</p>
        <p className="mt-1 text-sm text-slate">
          {RHYTHMS.find((r) => r.value === d.rhythm)!.label}
          {d.deadline && `, until ${longDate(d.deadline)}`}
          {partners > 0 && `, ${plural(partners, 'partner')}`}
        </p>
        <h3 className="mt-4 border-t border-line pt-4 text-sm font-semibold">Your check-ins</h3>
        {shown.length ? (
          <ol className="mt-2 space-y-2 text-[15px]">
            {shown.map((c, n) => (
              <li key={c.at}>
                {n === shown.length - 1 && dates.length > shown.length && <p className="mb-2 text-sm text-slate">and {dates.length - shown.length} more</p>}
                <div className="flex justify-between gap-4">
                  <span className="font-semibold">{checkInDay(c.at, timezone)}</span>
                  <span className="text-slate">{c.isFinal ? 'Final check-in' : '9:00 am'}</span>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-1 text-[15px] text-slate">Pick a deadline to see the dates.</p>
        )}
      </div>
    </aside>
  )
}
