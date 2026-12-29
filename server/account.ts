import type { Express, Request } from 'express'
import type { Pool } from 'pg'
import { z } from 'zod'
import { timingSafeEqual } from 'node:crypto'
import { Problem, transaction, type Db } from './db.ts'
import type { Mail } from './mail.ts'
import { credentials } from './validation.ts'

type Auth = <T>(
  req: Request,
  fn: (db: Db, id: string) => Promise<T>,
) => Promise<T>
const code = z.string().regex(/^[\w-]{43}$/)
const invalid = () => new Problem(422, 'Invalid or expired code.')
const unavailable = () => new Problem(503, 'Email delivery is unavailable.')
export function accounts(
  app: Express,
  pool: Pool,
  auth: Auth,
  mail: Mail | undefined,
  random: () => string,
  digest: (s: string) => string,
  derive: (p: string, s: string) => Promise<Buffer>,
  throttle: (p: Pool, key: string, n: number) => Promise<void>,
) {
  async function issue(
    db: Db,
    id: string,
    to: string,
    purpose: 'verify' | 'reset',
  ) {
    const value = random()
    await db.query(
      `INSERT INTO account_tokens VALUES($1,$2,$3,now()+interval '15 minutes')
  ON CONFLICT(owner_id,purpose) DO UPDATE SET digest=excluded.digest,expires=excluded.expires`,
      [id, purpose, digest(value)],
    )
    return { to, code: value, purpose }
  }
  async function deliver(item: Parameters<Mail>[0]) {
    try {
      await mail!(item)
    } catch {
      await pool.query('DELETE FROM account_tokens WHERE digest=$1', [
        digest(item.code),
      ])
      throw unavailable()
    }
  }
  app.post('/api/account/verify', async (req, res) => {
    if (!mail) throw unavailable()
    const item = await auth(req, async (db, id) => {
      await throttle(pool, 'verify:' + id, 4)
      const {
        rows: [a],
      } = await db.query(
        'SELECT email,verified_at FROM accounts WHERE id=$1 FOR UPDATE',
        [id],
      )
      if (a.verified_at) throw new Problem(409, 'Email already verified.')
      return issue(db, id, a.email, 'verify')
    })
    await deliver(item)
    res.json({ ok: true })
  })
  app.post('/api/account/confirm', async (req, res) => {
    const c = code.parse(req.body.code)
    await auth(req, async (db, id) => {
      const q = await db.query(
        "DELETE FROM account_tokens WHERE owner_id=$1 AND purpose='verify' AND digest=$2 AND expires>now()",
        [id, digest(c)],
      )
      if (!q.rowCount) throw invalid()
      await db.query('UPDATE accounts SET verified_at=now() WHERE id=$1', [id])
    })
    res.json({ ok: true })
  })
  app.post('/api/recover', async (req, res) => {
    if (!mail) throw unavailable()
    const email = credentials.shape.email.parse(req.body.email)
    await throttle(pool, 'recovery:' + req.ip, 30)
    await throttle(pool, 'recovery-address:' + email, 4)
    const item = await transaction(pool, async (db) => {
      const {
        rows: [a],
      } = await db.query(
        'SELECT id FROM accounts WHERE email=$1 AND verified_at IS NOT NULL FOR UPDATE',
        [email],
      )
      if (a) return issue(db, a.id, email, 'reset')
    })
    // Same response and no relay latency signal for unknown addresses.
    res.json({ ok: true })
    if (item) void deliver(item).catch(() => {})
  })
  app.post('/api/reset', async (req, res) => {
    await throttle(pool, 'reset:' + req.ip, 20)
    const input = z
      .strictObject({ code, password: credentials.shape.password })
      .parse(req.body)
    await transaction(pool, async (db) => {
      const {
        rows: [a],
      } = await db.query(
        `SELECT a.id FROM accounts a JOIN account_tokens t ON t.owner_id=a.id
   WHERE t.purpose='reset' AND t.digest=$1 AND t.expires>now() FOR UPDATE OF a,t`,
        [digest(input.code)],
      )
      if (!a) throw invalid()
      const salt = random(),
        hash = salt + ':' + (await derive(input.password, salt)).toString('hex')
      await db.query(
        'UPDATE accounts SET password_hash=$2,invite_digest=null,invite_expires=null,revision=revision+1 WHERE id=$1',
        [a.id, hash],
      )
      await db.query('DELETE FROM account_tokens WHERE owner_id=$1', [a.id])
      await db.query('DELETE FROM sessions WHERE owner_id=$1', [a.id])
    })
    res.json({ ok: true })
  })
  app.post(['/api/account/export', '/api/account/delete'], async (req, res) => {
    const erase = req.path.endsWith('/delete')
    const password = credentials.shape.password.parse(req.body.password)
    if (erase) z.literal('DELETE').parse(req.body.confirmation)
    await throttle(pool, 'manage:' + req.ip, 12)
    res.json(
      await auth(req, async (db, id) => {
        if (erase) await db.query('SELECT pg_advisory_xact_lock(120001)')
        const {
          rows: [a],
        } = await db.query(
          'SELECT email,password_hash,display_name,partner,verified_at,space FROM accounts WHERE id=$1 FOR UPDATE',
          [id],
        )
        const [salt, hex] = a.password_hash.split(':')
        if (
          !timingSafeEqual(
            await derive(password, salt),
            Buffer.from(hex, 'hex'),
          )
        )
          throw new Problem(403, 'Check your password.')
        if (!erase) {
          const records = await db.query(
            'SELECT space=$2 AS current, document FROM journals WHERE owner_id=$1',
            [id, a.space],
          )
          return {
            email: a.email,
            name: a.display_name,
            verified: !!a.verified_at,
            workspaces: records.rows,
          }
        }
        if (a.partner)
          await db.query(
            "UPDATE accounts SET partner=null,space=gen_random_uuid(),revision=revision+1,start_date=date_trunc('month',current_date)::date WHERE id=$1 AND partner=$2",
            [a.partner, id],
          )
        await db.query('SELECT delete_self()')
        return { ok: true }
      }),
    )
  })
}
