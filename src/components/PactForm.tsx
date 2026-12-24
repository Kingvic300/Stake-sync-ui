import { useState } from 'react'
import { longDate, RHYTHMS, type PactPreview, type Rhythm } from '../data/pacts'
import { cx } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useApiData } from '../lib/useApiData'
import { DatePicker } from './DatePicker'
import { Field } from './ui'

export interface PactDraft {
  goal: string
  reason: string
  rhythm: Rhythm
  deadline: string
}

/** Deadline limits and check-in dates for a draft, worked out by the server. */
export function usePactPreview(d: Pick<PactDraft, 'rhythm' | 'deadline'>, timezone: string) {
  const q = new URLSearchParams({ rhythm: d.rhythm, timezone, ...(d.deadline ? { deadline: d.deadline } : {}) })
  const { data } = useApiData<PactPreview>(`/pacts/preview?${q}`)
  // Keeps the last limits on screen while the next ones load.
  const [last, setLast] = useState<PactPreview | null>(null)
  if (data && data !== last) setLast(data)
  return { limits: data ?? last, dates: data?.dates ?? [] }
}

/** The server's limit too (pacts.controller.ts). */
const MAX_GOAL = 2000

interface FieldsProps {
  d: PactDraft
  set: (change: Partial<PactDraft>) => void
}

export function GoalFields({ d, set }: FieldsProps) {
  return (
    <div className="space-y-6">
      <Field label="Your goal" hint="What you’ll do.">
        <textarea
          value={d.goal}
          onChange={(e) => set({ goal: e.target.value })}
          maxLength={MAX_GOAL}
          rows={4}
          required
          placeholder="Solve one LeetCode problem a day"
          className={cx(inputClass, 'resize-y')}
        />
        <span className="mt-1 block text-right text-xs text-slate tabular">{d.goal.length}/{MAX_GOAL}</span>
      </Field>
      <Field label="Why it matters (optional)" hint="Only you can see this.">
        <textarea value={d.reason} onChange={(e) => set({ reason: e.target.value })} maxLength={500} rows={2} className={cx(inputClass, 'resize-y')} />
      </Field>
    </div>
  )
}

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Common deadlines in one tap: only the ones the server would accept. */
function quickDeadlines({ minDeadline, maxDeadline }: PactPreview) {
  const now = new Date()
  const inMonths = (n: number) => {
    const last = new Date(now.getFullYear(), now.getMonth() + n + 1, 0).getDate()
    return ymd(new Date(now.getFullYear(), now.getMonth() + n, Math.min(now.getDate(), last)))
  }
  // Late in the year, "end of the year" means the next one.
  const year = `${now.getFullYear()}-12-31` >= inMonths(1) ? now.getFullYear() : now.getFullYear() + 1
  return [
    { label: '1 month', date: inMonths(1) },
    { label: '3 months', date: inMonths(3) },
    { label: '6 months', date: inMonths(6) },
    { label: `End of ${year}`, date: `${year}-12-31` },
  ].filter((q) => q.date >= minDeadline && q.date <= maxDeadline)
}

export function RhythmFields({ d, set, limits }: FieldsProps & { limits: PactPreview | null }) {
  const early = Boolean(d.deadline && limits && d.deadline < limits.minDeadline)
  return (
    <div className="space-y-6">
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold">How often should we check in?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {RHYTHMS.map((r) => (
            <label
              key={r.value}
              className={cx(
                'flex h-12 cursor-pointer items-center justify-center rounded-xl px-3 text-[15px] font-semibold ring-inset has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cobalt',
                d.rhythm === r.value ? 'bg-cobalt-soft text-cobalt-deep ring-2 ring-cobalt' : 'bg-surface ring-1 ring-line hover:ring-slate',
              )}
            >
              <input type="radio" name="rhythm" className="sr-only" checked={d.rhythm === r.value} onChange={() => set({ rhythm: r.value })} />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <div className="mb-2 text-sm font-semibold">Deadline</div>
        {limits && (
          <div className="mb-2 flex flex-wrap gap-2">
            {quickDeadlines(limits).map((q) => (
              <button
                key={q.label}
                type="button"
                aria-pressed={d.deadline === q.date}
                onClick={() => set({ deadline: q.date })}
                className={cx(
                  'h-10 rounded-full px-4 text-sm font-semibold ring-inset',
                  d.deadline === q.date ? 'bg-cobalt-soft text-cobalt-deep ring-2 ring-cobalt' : 'ring-1 ring-line hover:ring-slate',
                )}
              >
                {q.label}
              </button>
            ))}
          </div>
        )}
        <DatePicker label="Deadline" value={d.deadline} min={limits?.minDeadline} max={limits?.maxDeadline} onChange={(deadline) => set({ deadline })} />
        {limits && !early && <p className="mt-2 text-sm text-slate">The earliest is {longDate(limits.minDeadline)}, so there’s time for one full check-in period.</p>}
        {early && <p className="mt-2 text-sm text-gold-ink">Pick a later date: there has to be room for one full check-in period.</p>}
      </div>
    </div>
  )
}

/** Everything at once, for editing a pact that's running. */
export function PactFields(props: FieldsProps & { limits: PactPreview | null }) {
  return (
    <div className="space-y-6">
      <GoalFields {...props} />
      <RhythmFields {...props} />
    </div>
  )
}
