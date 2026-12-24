import { KeyRound, ShieldCheck, Wallet } from 'lucide-react'
import { useRef } from 'react'
import { CtaBand, SectionHead } from '../../components/marketing'
import { Button } from '../../components/ui'
import { KlyroMark } from '../../components/KlyroMark'
import { useReveal } from '../../lib/useReveal'

const SUPPORT_EMAIL = 'stakesync2@gmail.com'

const klyroSteps = [
  { icon: KeyRound, title: 'Open Klyro', text: 'Tap Pay with Klyro. Klyro opens in its own window, where your passkey creates or unlocks your wallet.' },
  { icon: Wallet, title: 'Pay in USDC', text: 'Check the amount and approve the payment with your passkey in Klyro.' },
  { icon: ShieldCheck, title: 'Stellar confirms it', text: 'We check the payment on Stellar, then add your credits once it’s confirmed.' },
]

export function Partners() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)

  return (
    <div ref={root}>
      <section className="mx-auto max-w-[120rem] px-4 pt-14 pb-12 sm:px-6 md:pt-24 lg:px-12 2xl:px-16">
        <p className="text-sm font-semibold uppercase tracking-wider text-cobalt">Partners</p>
        <h1 className="mt-3 max-w-[22ch] text-4xl font-bold sm:text-5xl">The people we build with</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate">Partners make it easy to add money and keep your stakes safe. Each one is listed here once they’re live with us.</p>
      </section>

      <section className="mx-auto max-w-[120rem] px-4 pb-20 sm:px-6 lg:px-12 2xl:px-16">
        <article className="grid gap-10 rounded-[32px] bg-[#141416] p-6 text-white ring-1 ring-white/10 sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-14">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-[#FF5B2E]/15 px-3 py-1 text-sm font-semibold text-[#FF5B2E]">
              <span className="size-2 rounded-full bg-[#FF5B2E]" aria-hidden /> Stellar · USDC
            </span>
            <div className="mt-5 flex items-center gap-4"><KlyroMark size={56} /><h2 className="text-4xl font-bold leading-tight sm:text-5xl">Klyro</h2></div>
            <p className="mt-4 max-w-xl text-lg text-white/70">
              A multi-chain passkey wallet. Add money to Stake-Sync in USDC on Stellar from your Klyro wallet, with no browser extension.
            </p>
            <ul className="mt-6 space-y-3 text-[15px] text-white/70">
              <li className="flex gap-3"><ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#FF5B2E]" aria-hidden /> Klyro never holds Stake-Sync’s money, and we never see your keys.</li>
              <li className="flex gap-3"><KeyRound size={18} className="mt-0.5 shrink-0 text-[#FF5B2E]" aria-hidden /> Your passkey approves every payment.</li>
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button to="/signup">Create your account</Button>
              <Button to="/wallet" variant="secondary">Add money with Klyro</Button>
            </div>
          </div>

          <ol className="relative space-y-4">
            {klyroSteps.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-4 rounded-2xl bg-white/5 p-5">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#FF5B2E] text-[#141416]">
                  <Icon size={20} aria-hidden />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#FF5B2E]">Step {i + 1}</p>
                  <h3 className="mt-0.5 font-semibold">{title}</h3>
                  <p className="mt-1 text-[15px] text-white/70">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </article>
      </section>

      <section className="mx-auto max-w-[120rem] px-4 pb-20 sm:px-6 lg:px-12 2xl:px-16">
        <SectionHead title="Want to partner with us?" intro={<>Wallets, payment providers, and organisations are welcome. Write to <a className="font-semibold text-cobalt hover:underline" href={`mailto:${SUPPORT_EMAIL}?subject=Stake-Sync%20partnership`}>{SUPPORT_EMAIL}</a>.</>} />
      </section>

      <CtaBand title="Add money with Klyro" body="Create your account, then buy credits from your Klyro wallet." />
    </div>
  )
}
