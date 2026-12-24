import { Download, Share2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { longDate } from '../data/pacts'
import { buttonClass } from '../lib/styles'
import { useToast } from '../toast/context'
import { Sheet } from './Sheet'
import { Button } from './ui'

const W = 1080
const H = 1350
const PAD = 96
const DISPLAY = '"Bricolage Grotesque", ui-sans-serif, sans-serif'
const TEXT = '"Instrument Sans", ui-sans-serif, sans-serif'

/** Breaks text into lines that fit, splitting any single word that's wider than the card. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= width) {
      line = next
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const ch of word) {
      if (ctx.measureText(line + ch).width > width) {
        lines.push(line)
        line = ''
      }
      line += ch
    }
  }
  return [...lines, line]
}

/** The "My 2027 goal" card. Its colours are fixed, so it looks the same whatever theme made it. */
async function drawCard(goal: string, deadline: string): Promise<Blob> {
  await Promise.all([document.fonts.load(`700 96px ${DISPLAY}`), document.fonts.load(`600 40px ${TEXT}`)]).catch(() => undefined)
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#151826'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'top'

  ctx.fillStyle = '#e8a400'
  ctx.font = `700 56px ${DISPLAY}`
  ctx.fillText(`My ${deadline.slice(0, 4)} goal`, PAD, PAD)

  // The largest size at which the whole goal fits.
  let size = 120
  let lines: string[]
  do {
    size -= 4
    ctx.font = `700 ${size}px ${DISPLAY}`
    lines = wrap(ctx, goal, W - PAD * 2)
  } while (size > 44 && lines.length * size * 1.12 > 780)
  // A long goal is cut short, so it never runs over the deadline below it.
  const fits = Math.floor(780 / (size * 1.12))
  if (lines.length > fits) {
    let last = lines[fits - 1]
    while (last && ctx.measureText(`${last}…`).width > W - PAD * 2) last = last.slice(0, -1)
    lines = [...lines.slice(0, fits - 1), `${last.trimEnd()}…`]
  }
  ctx.fillStyle = '#ffffff'
  lines.forEach((l, i) => ctx.fillText(l, PAD, 220 + i * size * 1.12))

  ctx.fillStyle = '#b8bfd0'
  ctx.font = `600 40px ${TEXT}`
  ctx.fillText(`By ${longDate(deadline)}`, PAD, H - PAD - 180)

  // The Stake-Sync mark, as in Logo.tsx, on white so it shows on the dark card.
  const s = 72 / 32
  const box = (x: number, y: number, w: number, r: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.roundRect(PAD + x * s, H - PAD - 72 + y * s, w * s, w * s, r * s)
    ctx.fill()
  }
  box(0, 0, 32, 8, '#ffffff')
  box(7, 7, 8, 2, '#2b54f5')
  box(17, 7, 8, 2, '#2b54f5')
  box(7, 17, 8, 2, '#2b54f5')
  box(17, 17, 8, 2, '#e8a400')
  ctx.fillStyle = '#ffffff'
  ctx.font = `700 44px ${DISPLAY}`
  ctx.textBaseline = 'middle'
  ctx.fillText('Stake-Sync', PAD + 96, H - PAD - 34)

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'))
}

export function PactShareSheet({ goal, deadline, onClose }: { goal: string; deadline: string; onClose: () => void }) {
  const toast = useToast()
  const [image, setImage] = useState<{ url: string; file: File } | null>(null)
  const name = `my-${deadline.slice(0, 4)}-goal.png`

  useEffect(() => {
    let url = ''
    let alive = true
    drawCard(goal, deadline)
      .then((blob) => {
        if (!alive) return
        url = URL.createObjectURL(blob)
        setImage({ url, file: new File([blob], name, { type: 'image/png' }) })
      })
      .catch(() => alive && toast({ tone: 'error', title: 'Couldn’t make the image', body: 'Please try again.', inbox: false }))
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [goal, deadline, name, toast])

  const canShare = Boolean(image && navigator.canShare?.({ files: [image.file] }))
  return (
    <Sheet title="Share your goal" onClose={onClose} width={440}>
      {image ? <img src={image.url} alt={`My ${deadline.slice(0, 4)} goal: ${goal}`} className="mx-auto max-h-[55dvh] rounded-2xl" /> : <div className="mx-auto aspect-[4/5] max-h-[55dvh] animate-pulse rounded-2xl bg-tile" />}
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <a
          href={image?.url}
          download={name}
          aria-disabled={!image}
          className={buttonClass('primary', 'md', 'sm:flex-1')}
        >
          <Download size={17} /> Download
        </a>
        {canShare && (
          <Button variant="secondary" className="sm:flex-1" onClick={() => void navigator.share({ files: [image!.file] }).catch(() => undefined)}>
            <Share2 size={17} /> Share
          </Button>
        )}
      </div>
    </Sheet>
  )
}
