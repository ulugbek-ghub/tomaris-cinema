/**
 * Vercel serverless entry point (demo deployment).
 *
 * Every `/api/*` request is rewritten here by `vercel.json` and handled by the
 * same Express app the local server runs (`npm start`). The Express instance
 * is created once per warm serverless instance and reused across requests.
 *
 * The database lives in `/tmp` on Vercel (see `defaultDbPath` in
 * server/db.mjs): the demo works end to end, but data does not survive an
 * instance recycle. For persistent data the app needs a hosted database.
 */
import { createApp } from '../server/index.mjs'

let app

export default function handler(req, res) {
  app ??= createApp()
  return app(req, res)
}
