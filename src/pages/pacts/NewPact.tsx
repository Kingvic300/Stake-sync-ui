import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../../auth/context'
import { PactFields, usePactPreview, type PactDraft } from '../../components/PactForm'
import { Button, Field, PageHeader, Panel } from '../../components/ui'
import { checkInDay, type PactDetail } from '../../data/pacts'
import { api, ApiError } from '../../lib/api'
import { inputClass } from '../../lib/styles'
import { useToast } from '../../toast/context'

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
const SHOWN = 6

export function NewPact() {
  const { session } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [d, setDraft] = useState<PactDraft>({ goal: '', reason: '', rhythm: 'weekly', deadline: '' })
  const [partners, setPartners] = useState(['', ''])
  const [busy, setBusy] = useState(false)
  const { limits, dates } = usePactPreview(d, timezone)
  // The final check-in always shows, however many come before it.
  const shown = dates.length > SHOWN ? [...dates.slice(0, SHOWN - 1), dates[dates.length - 1]] : dates

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!d.deadline) return toast({ tone: 'error', title: 'Pick a deadline', inbox: false })
    setBusy(true)
    try {
      const emails = partners.map((p) => p.trim()).filter(Boolean)
      const p = await api<PactDetail>('/pacts', { method: 'POST', body: { goal: d.goal, reason: d.reason, rhythm: d.rhythm, deadline: d.deadline, timezone, partners: emails } })
      toast({ title: 'Your pact has started', body: emails.length ? 'We’ve emailed your partners.' : undefined, inbox: false })
      navigate(`/pacts/${p.id}`, { replace: true })
    } catch (err) {
      toast({ tone: 'error', title: 'Couldn’t start your pact', body: err instanceof ApiError ? err.message : 'Please try again.', inbox: false })
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-[72rem] px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader title="Start a Goal Pact" intro="Write down a goal and we’ll email you to ask how it’s going, until your deadline. It’s free, with no credits needed." />
      <form onSubmit={submit} className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Panel>
            <PactFields d={d} set={(c) => setDraft((x) => ({ ...x, ...c }))} limits={limits} />
          </Panel>
          <Panel>
            <h2 className="text-2xl font-bold">Accountability partners</h2>
            <p className="mt-2 text-slate">Invite up to two people, or none. They don’t need an account.</p>
            <p className="mt-4 rounded-2xl bg-gold-soft p-4 text-[15px] font-semibold text-gold-ink">Your partners will see your goal, answers and notes. We’ll tell them if you miss a check-in.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {partners.map((email, i) => (
                <Field key={i} label={`Partner ${i + 1} email (optional)`}>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setPartners((x) => x.map((v, j) => (j === i ? e.target.value : v)))}
                    maxLength={320}
                    autoComplete="off"
                    placeholder="friend@email.com"
                    className={inputClass}
                  />
                </Field>
              ))}
            </div>
          </Panel>
        </div>

        <Panel as="aside" className="lg:sticky lg:top-24">
          <h2 className="text-2xl font-bold">Your check-ins</h2>
          {shown.length ? (
            <ol className="mt-4 divide-y divide-line">
              {shown.map((c, i) => (
                <li key={c.at}>
                  {i === shown.length - 1 && dates.length > shown.length && <p className="pt-3 text-sm text-slate">and {dates.length - shown.length} more</p>}
                  <div className="flex justify-between gap-4 py-3">
                    <span className="font-semibold">{checkInDay(c.at, timezone)}</span>
                    <span className="text-slate">{c.isFinal ? 'Final check-in' : '9:00 am'}</span>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-slate">Pick a deadline to see the dates.</p>
          )}
          <p className="mt-4 border-t border-line pt-4 text-sm break-words text-slate">
            We’ll email {session?.email || 'you'} at 9:00 am ({timezone.replace(/_/g, ' ')}). These check-ins arrive even if you’ve turned other emails off. You can cancel any time.
          </p>
          <Button type="submit" size="lg" busy={busy} className="mt-5 w-full">
            Start my pact
          </Button>
        </Panel>
      </form>
    </div>
  )
}
