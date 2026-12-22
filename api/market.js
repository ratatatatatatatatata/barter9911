import pg from 'pg'
import { createClient } from '@supabase/supabase-js'
import { market } from '../server/market.js'
let pool
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const cover =
    req.method === 'GET' &&
    typeof req.query.cover === 'string' &&
    /^[0-9a-f-]{36}$/.test(req.query.cover)
  if (
    !cover &&
    (req.method !== 'POST' ||
      !req.headers['content-type']?.includes('application/json'))
  )
    return res.status(405).end()
  let db
  try {
    const {
      VITE_SUPABASE_URL: url,
      VITE_SUPABASE_PUBLISHABLE_KEY: key,
      DATABASE_URL,
    } = process.env
    if (!url || !key || !DATABASE_URL)
      return res.status(503).json({ error: 'Серверийн тохиргоо дутуу.' })
    let user = null
    if (req.headers.authorization) {
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
      const { data, error } = await client.auth.getUser(
        req.headers.authorization.replace(/^Bearer /, ''),
      )
      if (error || !data.user)
        return res.status(401).json({ error: 'Дахин нэвтэрнэ үү.' })
      user = data.user
    }
    pool ??= new pg.Pool({
      connectionString: DATABASE_URL,
      max: 3,
      connectionTimeoutMillis: 8000,
      idleTimeoutMillis: 10000,
      ssl: { rejectUnauthorized: true },
    })
    db = await pool.connect()
    if (cover) {
      const img = await market(db, null, 'cover', { id: req.query.cover })
      if (!img) return res.status(404).end()
      res.setHeader('Content-Type', 'image/jpeg')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      return res.status(200).send(Buffer.from(img.split(',')[1], 'base64'))
    }
    const data = await market(db, user, req.body.action, req.body.data)
    res.status(200).json({ data })
  } catch (e) {
    res
      .status(e.status || 500)
      .json({
        error: e.status ? e.message : 'Хүсэлт амжилтгүй. Дахин оролдоно уу.',
      })
  } finally {
    db?.release()
  }
}
