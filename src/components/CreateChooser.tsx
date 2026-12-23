import { ArrowRight, Target, Trophy, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router'
import { cx } from '../lib/format'
import { gsap, prefersMotion, useMotion } from '../lib/gsap'
import { Sheet } from './Sheet'

const CHOICES: { to: string; icon: LucideIcon; title: string; body: string; points: string[]; tone: string }[] = [
  {
    to: '/create',
    icon: Trophy,
    title: 'Challenge',
    body: 'Compete with others, with proof checked every day.',
    points: ['Stake credits, or play for free', 'Checked by apps, photos or friends'],
    tone: 'bg-cobalt-soft text-cobalt-deep',
  },
  {
    to: '/pacts/new',
    icon: Target,
    title: 'Goal Pact',
    body: 'Keep a personal goal, with check-ins by email.',
    points: ['Always free, no credits', 'Up to two partners keep you to it'],
    tone: 'bg-gold-soft text-gold-ink',
  },
]

/** "Create" asks what to make first, then opens that form. Mount it to open. */
export function CreateChooser({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const root = useRef<HTMLDivElement>(null)
  const picked = useRef(false)

  // Fetch both forms while the person decides, so the one they pick opens at once.
  useEffect(() => {
    void Promise.allSettled([import('../pages/app/Create'), import('../pages/pacts/NewPact')])
  }, [])

  useMotion(() => {
    gsap.from('[data-choice]', { y: 28, autoAlpha: 0, duration: 0.45, stagger: 0.08, delay: 0.12, ease: 'power3.out', clearProps: 'all' })
  }, root)

  function pick(to: string, card: HTMLElement) {
    if (picked.current) return
    picked.current = true
    const open = () => {
      navigate(to)
      onClose()
    }
    const panel = card.closest<HTMLElement>('[role="dialog"]')
    if (!prefersMotion() || !panel) return open()
    const others = [...root.current!.querySelectorAll('[data-choice]')].filter((c) => c !== card)
    // The choice steps forward, the rest falls away, then the form rises into its place.
    gsap
      .timeline({
        onComplete: () => {
          open()
          gsap.fromTo('#main', { y: 32, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: 'power3.out', clearProps: 'all' })
        },
      })
      .to(others, { autoAlpha: 0, scale: 0.94, duration: 0.2, ease: 'power2.in' })
      .to(card, { scale: 1.03, duration: 0.2, ease: 'power2.out' }, '<')
      .to(panel, { y: -24, autoAlpha: 0, duration: 0.25, ease: 'power2.in' }, '>0.05')
      .to(panel.parentElement!.querySelector('.sheet-scrim'), { autoAlpha: 0, duration: 0.25 }, '<')
  }

  return (
    <Sheet title="What do you want to create?" onClose={onClose} width={680}>
      <div ref={root} className="grid gap-3 pt-2 sm:grid-cols-2">
        {CHOICES.map(({ to, icon: Icon, title, body, points, tone }) => (
          <button
            key={to}
            type="button"
            data-choice
            onClick={(e) => pick(to, e.currentTarget)}
            className="group flex flex-col rounded-3xl bg-surface p-5 text-left ring-1 ring-line ring-inset transition-shadow hover:ring-2 hover:ring-cobalt"
          >
            <span className="flex items-center justify-between">
              <span className={cx('grid size-12 place-items-center rounded-2xl', tone)}>
                <Icon size={23} />
              </span>
              <ArrowRight size={20} className="text-slate transition-transform group-hover:translate-x-1" aria-hidden />
            </span>
            <span className="mt-4 text-xl font-bold">{title}</span>
            <span className="mt-1 text-[15px] text-slate">{body}</span>
            <span className="mt-4 space-y-1 border-t border-line pt-3 text-sm text-slate max-sm:hidden">
              {points.map((p) => (
                <span key={p} className="block">
                  {p}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
