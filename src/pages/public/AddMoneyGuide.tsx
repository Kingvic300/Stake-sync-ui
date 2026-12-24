import { ArrowUpRight, KeyRound, ShieldCheck } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { CtaBand, Faq, PageIntro, SectionHead } from '../../components/marketing'
import { Button } from '../../components/ui'
import { KlyroMark } from '../../components/KlyroMark'
import { cx } from '../../lib/format'
import { useReveal } from '../../lib/useReveal'

const payWithKlyro = [
  ['Open Buy credits', 'In Wallet, tap Buy credits. Klyro is the way to add money.'],
  ['Choose an amount', 'Enter how many USDC, from 1 up to 1,000 at a time. One USDC is ten credits.'],
  ['Pay in Klyro', 'Tap Pay with Klyro. Klyro opens in its own window: create your wallet or unlock it with your passkey, check the amount, and approve the payment.'],
  ['We confirm it on Stellar', 'Stake-Sync checks the payment on the Stellar network before adding credits. This usually takes a few seconds. Credits are added once, so a payment is never counted twice.'],
]

const cashOut = [
  ['Connect your Klyro wallet', 'In Wallet, tap Cash out and connect your Klyro wallet. Money only goes to the wallet linked to your account. A new one waits a short while first, to keep your account safe.'],
  ['Ask for the amount', 'Withdraw any bought credits, including winnings from bought-credit challenges. Welcome credits are play money and can’t be withdrawn.'],
  ['We send it', 'USDC goes straight to your Klyro wallet, usually within a minute. For naira, tap Cash out to bank: Klyro opens, you choose the bank account, and Klyro pays it.'],
]

/** Step-by-step guide to buying credits with Klyro, and withdrawing them. */
export function AddMoneyGuide() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)

  return (
    <div ref={root}>
      <PageIntro
        title="Buy credits in a few minutes"
        intro="Everything on Stake-Sync runs on credits. One US dollar is ten credits. Pay with Klyro, from your passkey wallet, in USDC."
      >
        <Button to="/wallet" size="lg">
          Open my wallet
        </Button>
      </PageIntro>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-[120rem] px-4 py-16 sm:px-6 lg:px-12 2xl:px-16">
          <div className="flex items-start gap-4 rounded-3xl bg-[#141416] p-6 text-white sm:p-8">
            <KlyroMark size={44} className="mt-0.5 shrink-0" />
            <div>
              <h2 className="font-sans text-lg font-semibold">Payments are handled by Klyro</h2>
              <p className="mt-2 text-[16px] text-white/70">
                Klyro is a multi-chain passkey wallet. You pay in USDC on Stellar, your passkey approves every payment, and Stake-Sync never sees your keys. Klyro’s own terms apply to your wallet.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Steps icon={<KeyRound size={20} />} title="Pay with Klyro" intro="Pay in USDC from your Klyro wallet. It takes a few taps and your passkey." steps={payWithKlyro} shaded />

      <Steps icon={<ArrowUpRight size={20} />} title="Taking money out" intro="Bought credits and what you win with them go to your Klyro wallet as USDC, and from there to your bank." steps={cashOut} />

      <section className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
        <SectionHead title="Questions" />
        <div className="mt-8">
          <Faq
            items={[
              { q: 'What’s the difference between bought and welcome credits?', a: 'Bought credits are paid for, and so is anything you win with them: you can withdraw them. Welcome credits are a free gift for trying challenges. They’re play money, can’t be withdrawn, and the two never mix in one challenge.' },
              { q: 'What is Klyro?', a: 'A multi-chain passkey wallet. You create it with your device’s passkey, or a security key, and you don’t need a browser extension. Stake-Sync and Klyro are separate companies, and Klyro’s own terms apply to your wallet.' },
              { q: 'Do I need to pay any fees to Stake-Sync?', a: 'Stake-Sync charges nothing to buy credits with Klyro. Stellar’s network fee is a fraction of a cent, and Klyro shows any charges of its own before you approve.' },
              {
                q: 'My payment didn’t show up',
                a: (
                  <>
                    Wait a minute: Stellar can take a few seconds to show it, and it is counted once. If it still hasn’t arrived, email{' '}
                    <a href="mailto:stakesync2@gmail.com" className="font-semibold text-cobalt underline">
                      stakesync2@gmail.com
                    </a>{' '}
                    with the payment’s transaction hash.
                  </>
                ),
              },
              { q: 'Which passkey or security key do I use?', a: 'The same one you used to create your Klyro wallet. A passkey only works with the device or security key it was created on, so if you have more than one, use the one that made the wallet.' },
              {
                q: 'Is my money safe in Stake-Sync?',
                a: (
                  <span className="inline-flex items-start gap-2">
                    <ShieldCheck size={18} className="mt-1 shrink-0 text-calm" />
                    A stake is locked to its challenge and paid out only by the rules everyone accepted, which can’t change once people join. Withdrawals go only to the Klyro wallet linked to your account, after a safety wait for a new one.
                  </span>
                ),
              },
            ]}
          />
        </div>
      </section>

      <CtaBand title="Ready to put something on the line?" body="Create an account, buy credits and join your first challenge." />
    </div>
  )
}

function Steps({ icon, title, intro, steps, shaded }: { icon: ReactNode; title: string; intro: string; steps: string[][]; shaded?: boolean }) {
  return (
    <section className={shaded ? 'mt-20 border-y border-line bg-surface' : 'mt-20'}>
      <div className={shaded ? 'mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16' : 'mx-auto max-w-[120rem] px-4 sm:px-6 lg:px-12 2xl:px-16'}>
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ground">{icon}</span>
          <SectionHead title={title} intro={intro} />
        </div>
        <ol data-reveal-group className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
          {steps.map(([t, body], i) => (
            <li key={t} className={cx('rounded-3xl p-6', shaded ? 'bg-ground' : 'bg-surface')}>
              <span className="font-display text-sm font-semibold text-cobalt tabular">Step {i + 1}</span>
              <h3 className="mt-1 font-sans text-lg font-semibold">{t}</h3>
              <p className="mt-1 text-[15px] text-slate">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
