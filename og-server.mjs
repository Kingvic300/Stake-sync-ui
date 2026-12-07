// Serves api/og.js outside Vercel: Caddy sends link-preview bots here (see the VPS Caddyfile).
import http from 'node:http'
import handler from './api/og.js'

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    req.query = Object.fromEntries(url.searchParams)
    res.status = (code) => ((res.statusCode = code), res)
    res.send = (body) => res.end(body)
    try {
      await handler(req, res)
    } catch {
      if (!res.headersSent) res.statusCode = 500
      res.end()
    }
  })
  .listen(3001, '0.0.0.0')
