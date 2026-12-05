import { CreditCard, Landmark } from 'lucide-react'
import { useApiData } from '../lib/useApiData'
import { KlyroPay, type KlyroInfo } from '../wallet/klyro/KlyroPay'
import { Sheet } from './Sheet'
import { Bone } from './Skeleton'
import { Button } from './ui'

/**
 * Buy credits. Klyro is the only way to add money: the person pays USDC from their Klyro wallet, and the
 * server confirms each payment on Stellar before adding credits. Bought credits can be withdrawn, along
 * with anything you win with them.
 */
export function BuyCreditsSheet(props: { onClose: () => void; start?: 'naira' | 'usdc' }) {
  const klyro = useApiData<KlyroInfo>('/credits/deposit/klyro')
  // Wait for Klyro's answer before drawing the sheet.
  const loading = !klyro.data && !klyro.error
  // Couldn't load (the toast says so): offer a retry, never "Coming soon" for what may be live.
  const failed = !klyro.data?.enabled && Boolean(klyro.error)
  const live = klyro.data?.enabled && klyro.data.appId && klyro.data.connectUrl && klyro.data.address && klyro.data.minUsdc && klyro.data.maxUsdc ? klyro.data : null

  return (
    <Sheet title="Buy credits" onClose={props.onClose}>
      {loading ? (
        <div className="space-y-3">
          <Bone className="h-10 w-full" />
          <Bone className="h-28 w-full" />
        </div>
      ) : failed ? (
        <div>
          <p className="text-[15px]">We couldn’t load the ways to buy credits. Check your connection and try again.</p>
          <Button variant="secondary" className="mt-5 w-full" onClick={() => klyro.refresh()}>
            Try again
          </Button>
        </div>
      ) : live ? (
        <div className="mt-1">
          <KlyroPay info={{ appId: live.appId!, connectUrl: live.connectUrl!, address: live.address!, minUsdc: live.minUsdc!, maxUsdc: live.maxUsdc! }} onDone={props.onClose} />
        </div>
      ) : (
        <Soon />
      )}
      {!loading && !failed && (
        <p className="mt-6 text-sm text-slate">Bought credits work in bought-credit challenges. You can withdraw them, and what you win with them, to your bank account.</p>
      )}
    </Sheet>
  )
}

function Soon() {
  return (
    <>
      <span className="inline-flex text-sm font-semibold text-gold-ink">Coming soon</span>
      <p className="mt-4 text-[15px]">Adding money with Klyro isn’t open yet. It will be here once it is.</p>
      <ul className="mt-5 space-y-3 text-[15px]">
        <li className="flex items-center gap-3">
          <Landmark size={18} className="shrink-0 text-slate" /> Klyro wallet in USDC
        </li>
        <li className="flex items-center gap-3">
          <CreditCard size={18} className="shrink-0 text-slate" /> Card and bank transfers are not offered
        </li>
      </ul>
    </>
  )
}
