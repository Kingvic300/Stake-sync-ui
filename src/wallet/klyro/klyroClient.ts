/**
 * Klyro Connect: the app's side of connect() and pay(). Each call opens Klyro's popup at
 * `${connectUrl}/connect?app=${appId}`; the person confirms with their passkey there, and this page never
 * sees a key. Protocol: the popup posts `klyro:ready`, we post `klyro:request` with an action, it posts
 * `klyro:result` with `{ result, error }` and closes. Klyro only answers origins registered for the app.
 *
 * window.open must run straight from a tap (no await before it), or the browser blocks the popup.
 */

export interface KlyroConfig {
  appId: string
  connectUrl: string
}

export class KlyroConnectError extends Error {
  readonly code: string
  /** code: closed, declined, blocked, timeout, or Klyro's own. */
  constructor(message: string, code: string) {
    super(message)
    this.code = code
  }
}

type Request = { action: 'connect' } | { action: 'pay'; requestId: string }

function call<T>(cfg: KlyroConfig, req: Request): Promise<T> {
  const origin = new URL(cfg.connectUrl).origin
  const popup = window.open(`${cfg.connectUrl}/connect?app=${encodeURIComponent(cfg.appId)}`, 'klyro-connect', 'popup,width=420,height=640')
  if (!popup) return Promise.reject(new KlyroConnectError('The browser blocked the Klyro window.', 'blocked'))
  return new Promise<T>((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (settled) return
      settled = true
      window.removeEventListener('message', onMessage)
      clearInterval(watch)
      clearTimeout(timer)
      fn()
    }
    function onMessage(e: MessageEvent) {
      if (e.source !== popup || e.origin !== origin) return
      const data = e.data as { type?: string; result?: T; error?: { message?: string; code?: string } }
      if (data?.type === 'klyro:ready') popup!.postMessage({ type: 'klyro:request', ...req }, origin)
      else if (data?.type === 'klyro:result') {
        finish(() => (data.error ? reject(new KlyroConnectError(data.error.message ?? 'Klyro didn’t finish that.', data.error.code ?? 'error')) : resolve(data.result as T)))
      }
    }
    window.addEventListener('message', onMessage)
    // The person closed the window without finishing.
    const watch = setInterval(() => popup.closed && finish(() => reject(new KlyroConnectError('You closed the Klyro window.', 'closed'))), 500)
    const timer = setTimeout(() => finish(() => reject(new KlyroConnectError('Klyro took too long to answer.', 'timeout'))), 10 * 60_000)
  })
}

export const klyroConnect = (cfg: KlyroConfig) => call<{ address: string; network: string }>(cfg, { action: 'connect' })
export const klyroPay = (cfg: KlyroConfig, requestId: string) => call<{ hash: string; address: string }>(cfg, { action: 'pay', requestId })

export function klyroErrorText(e: unknown): string {
  const code = (e as { code?: string })?.code
  if (code === 'closed') return 'You closed the Klyro window. Nothing was sent.'
  if (code === 'declined') return 'You declined in Klyro. Nothing was sent.'
  if (code === 'blocked') return 'Your browser blocked the Klyro window. Try again from a click.'
  if (code === 'timeout') return 'Klyro took too long. Please try again.'
  return 'Klyro couldn’t finish that. Please try again.'
}
