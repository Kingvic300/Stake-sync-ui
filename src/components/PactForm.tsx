import { useState } from 'react'
import { RHYTHMS, type PactPreview, type Rhythm } from '../data/pacts'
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

/** Goal, reason, rhythm and deadline: the same fields for a new pact and an edit. */
export function PactFields({ d, set, limits }: { d: PactDraft; set: (change: Partial<PactDraft>) => void; limits: PactPreview | null }) {
  const early = Boolean(d.deadline && limits && d.deadline < limits.minDeadline)
  return (
    <div className="space-y-6">
      <Field label="Your goal" hint="What you’ll do, in a few words.">
        <textarea
          value={d.goal}
          onChange={(e) => set({ goal: e.target.value })}
          maxLength={200}
          rows={2}
          required
          placeholder="Solve one LeetCode problem a day"
          className={cx(inputClass, 'resize-y')}
        />
        <span className="mt-1 block text-right text-xs text-slate tabular">{d.goal.length}/200</span>
      </Field>
      <Field label="Why it matters (optional)" hint="Only you can see this.">
        <textarea value={d.reason} onChange={(e) => set({ reason: e.target.value })} maxLength={500} rows={2} className={cx(inputClass, 'resize-y')} />
      </Field>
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
        <DatePicker label="Deadline" value={d.deadline} min={limits?.minDeadline} max={limits?.maxDeadline} onChange={(deadline) => set({ deadline })} />
        {early && <p className="mt-2 text-sm text-gold-ink">Pick a later date: there has to be room for one full check-in period.</p>}
      </div>
    </div>
  )
}
