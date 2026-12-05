import { Check, ExternalLink, Plus, Trash2, Wallet as WalletIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cx, cr, creditsToUsd, CREDITS_PER_USD, plural, shortDate, usdToCredits } from '../lib/format'
import { inputClass } from '../lib/styles'
import { useApiData } from '../lib/useApiData'
import { useLedger } from '../state/ledger-context'
import { useToast } from '../toast/context'
import { klyroCashOut, klyroConnect, klyroErrorText } from '../wallet/klyro/klyroClient'
import type { KlyroInfo } from '../wallet/klyro/KlyroPay'
import { Sheet } from './Sheet'
import { Bone } from './Skeleton'
import { Button } from './ui'

type Currency = 'NGN' | 'USDC'

interface PayoutAccount {
  id: string
  currency: Currency
  label: string
  accountName: string | null
  nameVerified: boolean
  /** Set while new details are still cooling off */
  opensAt: string | null
}
interface WithdrawalItem {
  id: string
  createdAt: string
  status: 'requested' | 'approved' | 'sending' | 'paid' | 'rejected' | 'cancelled' | 'reversed'
  currency: Currency
  credits: number
  /** Withdrawal fee, in credits, part of `credits` */
  fee?: number
  amount: string
  to: string
  note: string | null
  reference: string | null
}
interface Overview {
  cashable: number
  /** Bought credits still on hold after a recent card or bank payment, and when the last of them frees up */
  held?: number
  heldUntil?: string | null
  hold?: { cardDays: number; bankDays: number }
  /** Withdrawal fee: bps of the amount (150 = 1.5%), at least minUsd */
  fee?: { bps: number; minUsd: number }
  rates: { NGN: number | null; USDC: number }
  /** Payout types open right now (USDC is off until it's switched on) */
  currencies?: Currency[]
  limits: { minUsd: number; dailyMaxUsd: number; cooldownHours: number }
  accounts: PayoutAccount[]
  withdrawals: WithdrawalItem[]
}

const statusText: Record<WithdrawalItem['status'], string> = {
  requested: 'Being sent',
  approved: 'Being sent',
  sending: 'Being sent',
  paid: 'Sent',
  rejected: 'Not sent',
  cancelled: 'Cancelled',
  reversed: 'Came back',
}

const statusTone: Record<WithdrawalItem['status'], string> = {
  requested: 'text-gold-ink',
  approved: 'text-gold-ink',
  sending: 'text-gold-ink',
  paid: 'text-ink',
  rejected: 'text-miss',
  cancelled: 'text-slate',
  reversed: 'text-miss',
}

/** The fee on a withdrawal of `value` credits, as the server works it out: a share, at least the minimum, never more than the amount. */
function feeFor(value: number, fee: Overview['fee']) {
  if (!fee || value <= 0) return 0
  return Math.min(value, Math.max(Math.floor(value * fee.bps) / 10_000, fee.minUsd))
}

const holdText = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

const opensText = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/**
 * Cash out bought credits (and what was won with them) in three steps in one sheet: type the credits,
 * confirm, then watch them land in the member's Klyro wallet as USDC. From there "Cash out to bank"
 * opens Klyro, where they enter their bank details and Klyro pays the naira.
 */
export function CashOutSheet({ onClose }: { onClose: () => void }) {
  const data = useApiData<Overview>('/withdrawals')
  const klyroInfo = useApiData<KlyroInfo>('/credits/deposit/klyro')
  const ledger = useLedger()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const [accountId, setAccountId] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<'amount' | 'confirm' | 'done'>('amount')
  const [sent, setSent] = useState<{ id: string; receive: string; to: string; status: WithdrawalItem['status'] } | null>(null)
  const d = data.data

  // After confirming: follow the withdrawal until it lands (the server usually sends it at once).
  const sentId = sent?.id
  const sentStatus = sent?.status
  useEffect(() => {
    if (!sentId || sentStatus === 'paid' || sentStatus === 'rejected' || sentStatus === 'cancelled') return
    let tries = 0
    const t = setInterval(() => {
      tries += 1
      if (tries > 40) return clearInterval(t)
      api<Overview>('/withdrawals')
        .then((o) => {
          const w = o.withdrawals.find((x) => x.id === sentId)
          if (w && w.status !== sentStatus) setSent((prev) => (prev ? { ...prev, status: w.status } : prev))
        })
        .catch(() => {})
    }, 3000)
    return () => clearInterval(t)
  }, [sentId, sentStatus])

  if (!d) {
    return (
      <Sheet title="Cash out" onClose={onClose}>
        <div className="space-y-3">
          <Bone className="h-36 w-full" />
          <Bone className="h-16 w-full" />
        </div>
      </Sheet>
    )
  }

  const accounts = d.accounts.filter((a) => a.currency === 'USDC')
  if (adding || !accounts.length) {
    return (
      <AddAccount
        cooldownHours={d.limits.cooldownHours}
        usdc={(d.currencies ?? ['NGN']).includes('USDC')}
        onClose={accounts.length ? () => setAdding(false) : onClose}
        onAdded={(id) => {
          setAdding(false)
          setAccountId(id)
          data.refresh()
        }}
      />
    )
  }

  const account = accounts.find((a) => a.id === accountId) ?? accounts[0]
  // The box is in credits; everything below works in dollars, which is what the server keeps.
  const value = creditsToUsd(Number(amount))
  const fee = feeFor(value, d.fee)
  const net = value - fee
  const receive = net > 0 ? `${(Math.floor(net * 100) / 100).toFixed(2)} USDC` : null
  const held = d.held ?? 0
  const problem = account.opensAt
    ? `New wallets are held for ${plural(d.limits.cooldownHours, 'hour')} to keep your money safe. This one opens ${opensText(account.opensAt)}.`
    : value > d.cashable
      ? `You can cash out up to ${cr(d.cashable)}.${held > 0 && d.heldUntil ? ` ${cr(held)} you bought recently is on hold until ${holdText(d.heldUntil)}.` : ''}`
      : value > 0 && value < d.limits.minUsd
        ? `The smallest cash-out is ${cr(d.limits.minUsd)}.`
        : null
  const ok = value >= d.limits.minUsd && !problem && /^\d+(\.\d{1,2})?$/.test(amount)
  const maxCredits = Math.floor(usdToCredits(Math.min(d.cashable, d.limits.dailyMaxUsd)) * 100) / 100
  const showError = Boolean(problem && (value > 0 || account.opensAt))

  const klyroCfg = klyroInfo.data?.enabled && klyroInfo.data.appId && klyroInfo.data.connectUrl ? { appId: klyroInfo.data.appId, connectUrl: klyroInfo.data.connectUrl } : null

  async function confirm() {
    if (!ok || !receive) return
    setBusy(true)
    try {
      const w = await api<WithdrawalItem>('/withdrawals', { method: 'POST', body: { accountId: account.id, amount: value } })
      setSent({ id: w.id, receive, to: account.label, status: w.status })
      setStep('done')
      setAmount('')
      ledger.refresh()
      data.refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t cash out', body: e instanceof ApiError ? e.message : 'Nothing was taken. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function cancel(w: WithdrawalItem) {
    // Optimistic: shows as cancelled straight away, and goes back if the server says no.
    data.setData((prev) => (prev ? { ...prev, cashable: prev.cashable + w.credits, withdrawals: prev.withdrawals.map((x) => (x.id === w.id ? { ...x, status: 'cancelled' } : x)) } : prev))
    try {
      await api(`/withdrawals/${w.id}/cancel`, { method: 'POST' })
      toast({ title: 'Cash-out cancelled', body: `${cr(w.credits)} is back in your credits.` })
      ledger.refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t cancel', body: e instanceof ApiError ? e.message : 'Please try again.' })
    }
    data.refresh()
  }

  async function remove(a: PayoutAccount) {
    try {
      await api(`/withdrawals/accounts/${a.id}`, { method: 'DELETE' })
      if (accountId === a.id) setAccountId(null)
      data.refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t remove it', body: e instanceof ApiError ? e.message : 'Please try again.' })
    }
  }

  /** Opens Klyro's own cash-out: USDC in the member's Klyro wallet goes to their bank, all inside Klyro. */
  function cashOutInKlyro() {
    if (!klyroCfg) return
    klyroCashOut(klyroCfg)
      .then(() => toast({ title: 'Cash-out started in Klyro', body: 'The naira usually reaches your bank within minutes. Follow it in Klyro.' }))
      .catch((e) => toast({ tone: 'error', title: 'Cash-out didn’t start', body: klyroErrorText(e), inbox: false }))
  }

  function finish() {
    setSent(null)
    setStep('amount')
  }

  // ---------- 3. Done: the USDC lands in Klyro, then on to the bank ----------
  if (step === 'done' && sent) {
    const landed = sent.status === 'paid'
    const stopped = sent.status === 'rejected' || sent.status === 'cancelled' || sent.status === 'reversed'
    return (
      <Sheet
        title="Cash out"
        onClose={onClose}
        footer={
          landed && klyroCfg ? (
            <Button className="w-full" onClick={cashOutInKlyro}>
              Cash out to bank
            </Button>
          ) : (
            <Button className="w-full" variant={landed || stopped ? undefined : 'secondary'} onClick={landed || stopped ? onClose : finish}>
              {landed || stopped ? 'Done' : 'Back to cash out'}
            </Button>
          )
        }
      >
        <div className="flex flex-col items-center py-6 text-center">
          <span className={cx('grid size-14 place-items-center rounded-full', landed ? 'bg-cobalt-soft text-cobalt' : stopped ? 'bg-ground text-miss' : 'bg-ground text-slate')}>
            {landed ? <Check size={26} strokeWidth={2.5} /> : <WalletIcon size={24} className={stopped ? undefined : 'animate-pulse'} />}
          </span>
          <div className="mt-4 font-display text-4xl font-bold tabular">{sent.receive}</div>
          <p className="mt-2 max-w-xs text-slate">
            {landed
              ? `is in your Klyro wallet ${sent.to}.`
              : stopped
                ? 'wasn’t sent. Your credits are back in your balance.'
                : `is on its way to your Klyro wallet ${sent.to}. This usually takes under a minute.`}
          </p>
        </div>
        {landed && klyroCfg && (
          <p className="rounded-2xl bg-ground p-4 text-sm text-slate">
            Want naira? Tap <span className="font-semibold text-ink">Cash out to bank</span>. Klyro opens, you add your bank account, and Klyro sends the naira, usually within minutes.
          </p>
        )}
        {landed && (
          <button type="button" onClick={onClose} className="mt-3 w-full py-2 text-sm font-semibold text-slate hover:text-ink">
            Keep it in Klyro for now
          </button>
        )}
      </Sheet>
    )
  }

  // ---------- 2. Confirm ----------
  if (step === 'confirm' && ok && receive) {
    return (
      <Sheet
        title="Confirm cash-out"
        onClose={onClose}
        footer={
          <Button className="w-full" busy={busy} onClick={() => void confirm()}>
            Confirm
          </Button>
        }
      >
        <div className="py-4 text-center">
          <div className="text-sm text-slate">You get</div>
          <div className="mt-1 font-display text-5xl font-bold tabular">{receive}</div>
          <div className="mt-2 text-sm text-slate">in your Klyro wallet {account.label}</div>
        </div>
        <dl className="mt-2 space-y-2 rounded-2xl p-4 text-sm ring-1 ring-inset ring-line">
          <div className="flex justify-between gap-3">
            <dt className="text-slate">Credits</dt>
            <dd className="tabular">{cr(value)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate">Fee{d.fee && d.fee.bps > 0 ? ` (${d.fee.bps / 100}%)` : ''}</dt>
            <dd className="tabular">{fee > 0 ? cr(fee) : 'Free'}</dd>
          </div>
          <div className="flex justify-between gap-3 border-t border-line pt-2 font-semibold">
            <dt>You get</dt>
            <dd className="tabular">{receive}</dd>
          </div>
        </dl>
        <button type="button" onClick={() => setStep('amount')} className="mt-3 w-full py-2 text-sm font-semibold text-slate hover:text-ink">
          Change amount
        </button>
      </Sheet>
    )
  }

  // ---------- 1. Amount ----------
  return (
    <Sheet
      title="Cash out"
      onClose={onClose}
      footer={
        <Button className="w-full" disabled={!ok} onClick={() => setStep('confirm')}>
          {ok && receive ? `Continue · ${receive}` : 'Continue'}
        </Button>
      }
    >
      <section className="rounded-2xl bg-ground px-4 pt-5 pb-4 text-center">
        <label htmlFor="cashout-amount" className="text-sm text-slate">
          Credits to cash out
        </label>
        <input
          id="cashout-amount"
          inputMode="decimal"
          autoComplete="off"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && ok && setStep('confirm')}
          placeholder="0"
          aria-invalid={showError}
          aria-describedby="cashout-help"
          className={cx('mt-1 w-full bg-transparent text-center font-display text-5xl font-bold tabular outline-none placeholder:text-line', showError ? 'text-miss' : 'text-ink')}
        />
        <div className="mt-2 flex items-center justify-center gap-2 text-sm">
          <span className="text-slate">{cr(d.cashable)} available</span>
          {maxCredits > 0 && (
            <button type="button" onClick={() => setAmount(String(maxCredits))} className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-cobalt ring-1 ring-inset ring-line hover:ring-cobalt">
              Max
            </button>
          )}
        </div>
        <p id="cashout-help" className={cx('mt-3 text-sm', showError ? 'text-miss' : 'text-slate')}>
          {showError ? problem : receive && ok ? `You get ${receive}${fee > 0 ? ` after the ${cr(fee)} fee` : ''}` : `${CREDITS_PER_USD} credits = 1 USDC`}
        </p>
      </section>

      {held > 0 && d.heldUntil && (
        <p className="mt-3 text-sm text-slate">
          <span className="font-semibold text-ink">{cr(held)} on hold until {holdText(d.heldUntil)}.</span> Credits bought by card wait {d.hold?.cardDays ?? 14} days and by bank transfer{' '}
          {d.hold?.bankDays ?? 7} days before they can be cashed out. You can stake them meanwhile.
        </p>
      )}

      {/* Where it lands. One wallet: a single line. More: pick one. */}
      {accounts.length === 1 ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl p-3 ring-1 ring-inset ring-line">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-ground text-slate">
            <WalletIcon size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-slate">Lands in your Klyro wallet</span>
            <span className="block truncate font-semibold">{account.label}</span>
          </span>
          <button type="button" aria-label={`Remove ${account.label}`} onClick={() => void remove(account)} className="grid size-10 shrink-0 place-items-center rounded-xl text-slate hover:bg-ground hover:text-miss">
            <Trash2 size={16} />
          </button>
        </div>
      ) : (
        <fieldset className="mt-4">
          <legend className="text-sm text-slate">Lands in</legend>
          <ul className="mt-2 space-y-2">
            {accounts.map((a) => {
              const on = account.id === a.id
              return (
                <li key={a.id} className={cx('flex items-center rounded-2xl ring-inset', on ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'ring-1 ring-line hover:ring-slate')}>
                  <button type="button" aria-pressed={on} onClick={() => setAccountId(a.id)} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left">
                    <WalletIcon size={16} className="shrink-0 text-slate" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{a.label}</span>
                      <span className="block truncate text-sm text-slate">{a.opensAt ? `Opens ${opensText(a.opensAt)}` : 'Klyro wallet'}</span>
                    </span>
                  </button>
                  <button type="button" aria-label={`Remove ${a.label}`} onClick={() => void remove(a)} className="mr-1 grid size-10 shrink-0 place-items-center rounded-xl text-slate hover:bg-white hover:text-miss">
                    <Trash2 size={16} />
                  </button>
                </li>
              )
            })}
          </ul>
        </fieldset>
      )}
      {accounts.length < 3 && (
        <button type="button" onClick={() => setAdding(true)} className="mt-2 inline-flex items-center gap-1.5 py-1 text-sm font-semibold text-cobalt">
          <Plus size={16} /> Add another wallet
        </button>
      )}

      {klyroCfg && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ring-1 ring-inset ring-line">
          <p className="min-w-0 flex-1 text-sm text-slate">Already have USDC in Klyro? Send it to your bank.</p>
          <Button variant="secondary" size="sm" onClick={cashOutInKlyro}>
            Cash out to bank
          </Button>
        </div>
      )}

      {d.withdrawals.length > 0 && (
        <section className="mt-7">
          <h3 className="text-sm font-semibold">Recent cash-outs</h3>
          <ul className="mt-2 divide-y divide-line">
            {d.withdrawals.slice(0, 6).map((w) => {
              const tx = w.status === 'paid' && w.currency === 'USDC' && w.reference && /^[0-9a-f]{64}$/i.test(w.reference) ? w.reference : null
              const faded = w.status === 'cancelled'
              return (
                <li key={w.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <div className={cx('font-semibold tabular', faded && 'text-slate')}>{w.amount}</div>
                    <div className="truncate text-sm text-slate">
                      to {w.to} · {shortDate(w.createdAt)}
                    </div>
                    {(w.status === 'rejected' || w.status === 'reversed') && (
                      <p className="mt-1 text-sm text-slate">
                        {w.status === 'rejected' && w.note ? `${w.note}. ` : ''}Your credits were returned.
                      </p>
                    )}
                    {w.status === 'paid' && w.reference && !tx && <p className="mt-1 truncate text-sm text-slate">Reference {w.reference}</p>}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {w.status === 'requested' ? (
                      <Button variant="secondary" size="sm" onClick={() => void cancel(w)}>
                        Cancel
                      </Button>
                    ) : (
                      <span className={cx('text-sm font-semibold whitespace-nowrap', statusTone[w.status])}>{statusText[w.status]}</span>
                    )}
                    {w.status === 'requested' && <span className="text-xs text-slate">{statusText.requested}</span>}
                    {tx && (
                      <a href={`https://stellar.expert/explorer/public/tx/${tx}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-cobalt hover:underline">
                        View on Stellar <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

    </Sheet>
  )
}

function AddAccount({ cooldownHours, usdc, onClose, onAdded }: { cooldownHours: number; usdc: boolean; onClose: () => void; onAdded: (id: string) => void }) {
  const toast = useToast()
  const [address, setAddress] = useState('')
  const [busy, setBusy] = useState(false)
  const klyro = useApiData<KlyroInfo>('/credits/deposit/klyro')
  const cfg = klyro.data?.enabled && klyro.data.appId && klyro.data.connectUrl ? { appId: klyro.data.appId, connectUrl: klyro.data.connectUrl } : null
  // A Stellar address (a Klyro wallet is a contract, so it starts with C). Withdrawals go only to the wallet linked to your account.
  const ok = /^[GC][A-Z2-7]{55}$/.test(address.trim())

  /** Asks Klyro for this person's wallet and links it to the account, so it can take withdrawals. */
  async function connectKlyro() {
    if (!cfg) {
      toast({ tone: 'error', title: 'Klyro isn’t open yet', body: 'Try again later.' })
      return
    }
    setBusy(true)
    try {
      // Opened straight from the tap: no await before this, or the browser blocks Klyro's window.
      const { address: wallet } = await klyroConnect(cfg)
      await api('/credits/deposit/klyro/wallet', { method: 'POST', body: { address: wallet } })
      setAddress(wallet)
      toast({ title: 'Klyro wallet connected', body: 'Tap Save to use it for withdrawals.' })
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t connect Klyro', body: e instanceof ApiError ? e.message : klyroErrorText(e) })
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!ok) return
    setBusy(true)
    try {
      const a = await api<PayoutAccount>('/withdrawals/accounts', { method: 'POST', body: { currency: 'USDC', address: address.trim() } })
      toast({ title: 'Klyro wallet saved', body: `You can withdraw to it in ${plural(cooldownHours, 'hour')}. That wait keeps your money safe if someone gets into your account.` })
      onAdded(a.id)
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t save that wallet', body: e instanceof ApiError ? e.message : 'Please try again.' })
      setBusy(false)
    }
  }

  return (
    <Sheet
      title="Where should we send it?"
      onClose={onClose}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok || !usdc} onClick={() => void save()}>
          Save
        </Button>
      }
    >
      <div className="space-y-3">
        <Button variant="secondary" className="w-full" busy={busy} disabled={!usdc || !cfg} onClick={() => void connectKlyro()}>
          Connect my Klyro wallet
        </Button>
        <p className="text-sm text-slate">Connect your Klyro wallet first. Then it fills in below.</p>
        <label className="block">
          <span className="text-sm font-semibold">Your Klyro wallet</span>
          <span className="mt-0.5 block text-sm text-slate">Withdrawals go only to the Klyro wallet linked to your account. Tap Connect above to link it.</span>
          <input value={address} onChange={(e) => setAddress(e.target.value.trim().toUpperCase())} maxLength={56} className={cx(inputClass, 'mt-2 font-mono')} autoComplete="off" spellCheck={false} />
        </label>
        <p className="text-sm text-slate">Keep a backup of your Klyro wallet. If you lose access without one, Klyro can’t move this money.</p>
        {!usdc && <p className="text-sm text-miss">Withdrawals to Klyro aren’t open yet.</p>}
      </div>
    </Sheet>
  )
}
