import { ExternalLink, Plus, Trash2, Wallet as WalletIcon } from 'lucide-react'
import { useState } from 'react'
import { api, ApiError } from '../lib/api'
import { cx, cr, creditsToUsd, CREDITS_PER_USD, plural, shortDate } from '../lib/format'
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
 * Withdraw bought credits (and what was won with them) to a Nigerian bank account in naira, or as
 * USDC. The credits leave the balance as soon as you ask; the team checks and sends it, and it can
 * be cancelled until then.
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
  const d = data.data

  if (!d) {
    return (
      <Sheet title="Withdraw" onClose={onClose}>
        <div className="space-y-3">
          <Bone className="h-16 w-full" />
          <Bone className="h-12 w-full" />
          <Bone className="h-12 w-full" />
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
  const rate = account.currency === 'NGN' ? d.rates.NGN : 1
  const fee = feeFor(value, d.fee)
  const net = value - fee
  const receive = rate && net > 0 ? (account.currency === 'NGN' ? `₦${(Math.floor(net * rate * 100) / 100).toLocaleString('en', { minimumFractionDigits: 2 })}` : `${(Math.floor(net * 100) / 100).toFixed(2)} USDC`) : null
  const feeNote = d.fee && d.fee.bps > 0 ? `${d.fee.bps / 100}% fee${d.fee.minUsd > 0 ? `, at least ${cr(d.fee.minUsd)}` : ''}` : null
  const held = d.held ?? 0
  const problem = account.opensAt
    ? `New payout details are held for ${plural(d.limits.cooldownHours, 'hour')} to keep your money safe. This one opens ${opensText(account.opensAt)}.`
    : account.currency === 'NGN' && !d.rates.NGN
      ? 'Naira withdrawals are being set up. Choose a USDC address, or try again later.'
      : value > d.cashable
        ? `You can withdraw up to ${cr(d.cashable)}.${held > 0 && d.heldUntil ? ` ${cr(held)} you bought recently is on hold until ${holdText(d.heldUntil)}.` : ''}`
        : value > 0 && value < d.limits.minUsd
          ? `The smallest withdrawal is ${cr(d.limits.minUsd)}.`
          : null
  const ok = value >= d.limits.minUsd && !problem && /^\d+(\.\d{1,2})?$/.test(amount)

  async function submit() {
    if (!ok) return
    setBusy(true)
    try {
      const w = await api<{ status: WithdrawalItem['status'] }>('/withdrawals', { method: 'POST', body: { accountId: account.id, amount: value } })
      toast(
        w?.status === 'paid'
          ? { title: 'Withdrawal sent', body: `${receive} is on its way to ${account.label}.` }
          : { title: 'Sending your withdrawal', body: `${receive} to ${account.label}. It goes out in a few minutes, and we’ll let you know when it lands.` },
      )
      setAmount('')
      ledger.refresh()
      data.refresh()
    } catch (e) {
      toast({ tone: 'error', title: 'Couldn’t request the withdrawal', body: e instanceof ApiError ? e.message : 'Nothing was taken. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function cancel(w: WithdrawalItem) {
    // Optimistic: shows as cancelled straight away, and goes back if the server says no.
    data.setData((prev) => (prev ? { ...prev, cashable: prev.cashable + w.credits, withdrawals: prev.withdrawals.map((x) => (x.id === w.id ? { ...x, status: 'cancelled' } : x)) } : prev))
    try {
      await api(`/withdrawals/${w.id}/cancel`, { method: 'POST' })
      toast({ title: 'Withdrawal cancelled', body: `${cr(w.credits)} is back in your credits.` })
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

  const klyroCfg = klyroInfo.data?.enabled && klyroInfo.data.appId && klyroInfo.data.connectUrl ? { appId: klyroInfo.data.appId, connectUrl: klyroInfo.data.connectUrl } : null

  /** Opens Klyro's own cash-out: USDC already in the member's Klyro wallet goes to their bank, all inside Klyro. */
  function cashOutInKlyro() {
    if (!klyroCfg) return
    klyroCashOut(klyroCfg)
      .then(() => toast({ title: 'Cash-out started in Klyro', body: 'The naira usually reaches your bank within minutes. Follow it in Klyro.' }))
      .catch((e) => toast({ tone: 'error', title: 'Cash-out didn’t start', body: klyroErrorText(e), inbox: false }))
  }

  return (
    <Sheet
      title="Withdraw"
      onClose={onClose}
      footer={
        <Button className="w-full" busy={busy} disabled={!ok} onClick={() => void submit()}>
          {receive ? `Withdraw ${receive}` : 'Withdraw'}
        </Button>
      }
    >
      <div className="rounded-2xl bg-ground p-4">
        <div className="text-sm text-slate">You can withdraw</div>
        <div className="font-display text-3xl font-bold tabular">{cr(d.cashable)}</div>
        <div className="text-sm text-slate">Bought credits and what you won with them. Welcome credits stay in the app.</div>
        {held > 0 && d.heldUntil && (
          <p className="mt-2 text-sm">
            <span className="font-semibold">{cr(held)} on hold until {holdText(d.heldUntil)}.</span>{' '}
            <span className="text-slate">
              Credits bought by card wait {d.hold?.cardDays ?? 14} days and by bank transfer {d.hold?.bankDays ?? 7} days before they can be withdrawn, in case the payment is reversed. You can stake them meanwhile.
            </span>
          </p>
        )}
      </div>

      {klyroCfg && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ring-1 ring-inset ring-line">
          <p className="min-w-0 flex-1 text-sm text-slate">Already sent to your Klyro wallet? Cash it out to your bank in Klyro.</p>
          <Button variant="secondary" size="sm" onClick={cashOutInKlyro}>
            Cash out to bank
          </Button>
        </div>
      )}

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">Send to</legend>
        <ul className="mt-2 space-y-2">
          {accounts.map((a) => (
            <li key={a.id} className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={account.id === a.id}
                onClick={() => setAccountId(a.id)}
                className={cx('flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 text-left ring-1 ring-inset', account.id === a.id ? 'bg-cobalt-soft ring-2 ring-cobalt' : 'ring-line hover:ring-slate')}
              >
                <WalletIcon size={18} className="shrink-0 text-slate" />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{a.label}</span>
                  <span className="block truncate text-sm text-slate">
                    USDC wallet
                    {a.opensAt ? `. Opens ${opensText(a.opensAt)}` : ''}
                  </span>
                </span>
              </button>
              <button type="button" aria-label={`Remove ${a.label}`} onClick={() => void remove(a)} className="grid size-10 shrink-0 place-items-center rounded-xl text-slate hover:bg-ground hover:text-miss">
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
        {accounts.length < 3 && (
          <button type="button" onClick={() => setAdding(true)} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-cobalt">
            <Plus size={16} /> Add a bank account or USDC address
          </button>
        )}
      </fieldset>

      <label className="mt-5 block">
        <span className="text-sm font-semibold">Credits to withdraw</span>
        <span className="mt-0.5 block text-sm text-slate">
          {account.currency === 'NGN' ? (d.rates.NGN ? `1 credit = ₦${(d.rates.NGN / CREDITS_PER_USD).toLocaleString('en', { maximumFractionDigits: 2 })}.` : '') : `${CREDITS_PER_USD} credits = 1 USDC.`} Up to {cr(d.limits.dailyMaxUsd)} a day.{feeNote ? ` ${feeNote}.` : ''}
        </span>
        <div className="relative mt-2">
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
            placeholder="0.00"
            aria-invalid={Boolean(problem && value > 0)}
            className={cx(inputClass, 'pr-20 font-display text-lg font-semibold tabular', problem && value > 0 && 'ring-miss')}
          />
          <button type="button" onClick={() => setAmount(String(Math.min(d.cashable, d.limits.dailyMaxUsd)))} className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg px-2 py-1 text-sm font-semibold text-cobalt hover:bg-ground">
            Max
          </button>
        </div>
      </label>
      {problem ? (
        <p className="mt-2 text-sm text-miss">{problem}</p>
      ) : (
        receive && (
          <p className="mt-2 text-sm text-slate">
            You get {receive}
            {fee > 0 ? ` after the ${cr(fee)} fee` : ''}. It’s sent to your Klyro wallet right away.
          </p>
        )
      )}

      {d.withdrawals.length > 0 && (
        <section className="mt-7">
          <h3 className="text-sm font-semibold">Recent withdrawals</h3>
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
