import { expoPush, preference, optIn } from './reminders.ts'
import { accounts } from './account.ts'
import { mailRelay, type Mail } from './mail.ts'
import {
  allowed,
  required,
  freeFeatures,
  type Grants,
} from '../src/features.ts'
import express, { type Request, type Response } from 'express'
import helmet from 'helmet'
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { type Pool } from 'pg'
import { z } from 'zod'
import { transaction, type Db, Problem } from './db.ts'
import { isDeepStrictEqual } from 'node:util'
import { draft, request, registration, credentials } from './validation.ts'
import { dispatch, loadSpace } from './workspace.ts'
import { aiRoute, configured } from './ai.ts'

const random = () => randomBytes(32).toString('base64url')
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const hash = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, key) => (err ? reject(err) : resolve(key)),
    ),
  )
let hashing = 0
async function derive(password: string, salt: string) {
  if (hashing >= 2) throw new Problem(429, 'Please try again shortly.')
  hashing++
  try {
    return await hash(password, salt)
  } finally {
    hashing--
  }
}
async function throttle(pool: Pool, subject: string, max: number) {
  const { rows } = await pool.query(
    `INSERT INTO login_windows VALUES ($1,1,now()+interval '15 minutes')
 ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN login_windows.expires<now() THEN 1 ELSE login_windows.attempts+1 END,
 expires=CASE WHEN login_windows.expires<now() THEN excluded.expires ELSE login_windows.expires END RETURNING attempts`,
    [digest(subject)],
  )
  if (rows[0].attempts > max)
    throw new Problem(429, 'Too many attempts. Try again later.')
}
export function createApp(
  pool: Pool,
  origin: string,
  mail: Mail | undefined = mailRelay(),
  grants: Grants = freeFeatures,
  pushAvailable = !!expoPush(),
) {
  const secure = origin.startsWith('https://')
  if (!secure && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
    throw Error('A secure public origin or local development URL is required.')
  const cookie = secure ? '__Host-twelve' : 'twelve_dev'
  const cookieOptions = {
    sameSite: 'strict' as const,
    secure,
    httpOnly: true,
    path: '/',
  }
  function session(req: Request) {
    const bearer = req.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1]
    const stored = req.headers.cookie
      ?.split(/;\s*/)
      .find((t) => t.startsWith(cookie + '='))
      ?.slice(cookie.length + 1)
    return digest(bearer ?? stored ?? '')
  }
  const app = express()
  app.disable('x-powered-by')
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'upgrade-insecure-requests': secure ? [] : null,
          'font-src': ["'self'", 'data:'],
        },
      },
      strictTransportSecurity: secure ? undefined : false,
    }),
  )
  app.get('/health', async (_, res) => {
    await pool.query('SELECT 1')
    res.json({ ok: true })
  })
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store')
      if (req.get('origin') && req.get('origin') !== origin)
        throw new Problem(403, 'Origin denied.')
      if (
        req.method !== 'GET' &&
        (!req.is('application/json') || req.get('x-twelve') !== '1')
      )
        throw new Problem(403, 'JSON client required.')
      next()
    },
    express.json({ limit: '160kb' }),
  )

  app.post(['/api/register', '/api/login'], async (req, res) => {
    const signup = req.path === '/api/register'
    if (signup && process.env.ALLOW_REGISTRATION !== 'true')
      throw new Problem(403, 'Registration is closed.')
    const data = (signup ? registration : credentials).parse(req.body)
    await throttle(pool, 'ip:' + req.ip, 80)
    await throttle(pool, 'email:' + data.email, 12)
    let id: string, matched: string | undefined
    if (signup) {
      const salt = random()
      const value =
        salt + ':' + (await derive(data.password, salt)).toString('hex')
      const { rows } = await pool.query(
        'INSERT INTO accounts(email,display_name,password_hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id',
        [data.email, registration.parse(data).name, value],
      )
      if (!rows.length) throw new Problem(409, 'Could not create this account.')
      id = rows[0].id
    } else {
      const {
        rows: [account],
      } = await pool.query(
        'SELECT id,password_hash FROM accounts WHERE email=$1',
        [data.email],
      )
      const [salt, expected] = (
        account?.password_hash ?? random() + ':' + '0'.repeat(128)
      ).split(':')
      const match = timingSafeEqual(
        await derive(data.password, salt),
        Buffer.from(expected, 'hex'),
      )
      if (!match || !account)
        throw new Problem(401, 'Check your email and password.')
      id = account.id
      matched = account.password_hash
    }
    const token = random()
    const sessionInsert = await pool.query(
      "INSERT INTO sessions(digest,owner_id,expires) SELECT $1,id,now()+interval '7 days' FROM accounts WHERE id=$2 AND ($3::text IS NULL OR password_hash=$3) FOR UPDATE",
      [digest(token), id, matched],
    )
    if (!sessionInsert.rowCount) throw new Problem(401, 'Sign in again.')
    if (req.get('x-twelve-native') === '1' && !req.get('origin'))
      res.json({ token })
    else
      res
        .cookie(cookie, token, { ...cookieOptions, maxAge: 604800000 })
        .json({ ok: true })
  })
  const authorized = <T>(
    req: Request,
    fn: (db: Db, id: string) => Promise<T>,
  ) =>
    transaction(pool, async (db) => {
      const {
        rows: [sessionRow],
      } = await db.query(
        'SELECT owner_id FROM sessions WHERE digest=$1 AND expires>now()',
        [session(req)],
      )
      if (!sessionRow) throw new Problem(401, 'Please sign in.')
      const id: string = sessionRow.owner_id
      const expected = req.get('x-twelve-viewer')
      if (expected && expected !== id)
        throw new Problem(
          409,
          'The signed-in account changed. Reload the page.',
        )
      if (req.method === 'POST' && !req.get('authorization') && !expected)
        throw new Problem(403, 'Reload your account.')
      await db.query("SELECT set_config('twelve.viewer',$1,true)", [id])
      return fn(db, id)
    })
  app.post('/api/logout', async (req, res) => {
    await authorized(req, async (db) => {
      await db.query('DELETE FROM sessions WHERE digest=$1', [session(req)])
    })
    res.clearCookie(cookie, cookieOptions).json({ ok: true })
  })
  accounts(app, pool, authorized, mail, random, digest, derive, throttle)
  async function payload(db: Db, id: string) {
    const { scope, revision, verified } = await loadSpace(db, id)
    const pushEnabled = !!(
      await db.query(
        'SELECT 1 FROM reminder_devices d JOIN sessions s ON d.session_digest=s.digest WHERE d.owner_id=$1 AND s.expires>now()',
        [id],
      )
    ).rowCount
    return {
      scope,
      revision,
      verified,
      grants,
      pushAvailable,
      pushEnabled,
      mail: !!mail,
      ai: configured(),
    }
  }
  app.get('/api/me', async (req, res) => {
    res.json(await authorized(req, payload))
  })
  app.post('/api/reminders', async (req, res) => {
    const input = optIn.parse(req.body)
    if (input.enabled && !allowed('reminders.push', grants))
      throw new Problem(403, 'Feature unavailable.')
    if (input.enabled && !pushAvailable)
      throw new Problem(503, 'Push delivery is off.')
    res.json(
      await authorized(req, async (db, id) => {
        const { scope, space } = await loadSpace(db, id)
        await preference(db, id, session(req), space, scope.own.plans, input)
        return payload(db, id)
      }),
    )
  })
  app.post('/api/draft', async (req, res) => {
    const d = draft.parse(req.body)
    await authorized(req, async (db, id) => {
      const { scope, space } = await loadSpace(db, id)
      if (
        space !== d.space ||
        scope.own.complete ||
        !isDeepStrictEqual(scope.own.draft, d.previous)
      )
        throw new Problem(
          409,
          'Draft changed elsewhere. Review the latest answers before saving.',
        )
      await db.query(
        `INSERT INTO journals(owner_id,space,document) VALUES($1,$2,$3)
 ON CONFLICT(owner_id,space) DO UPDATE SET document=excluded.document,updated_at=now()`,
        [id, space, { ...scope.own, draft: d.profile }],
      )
    })
    res.json({ ok: true })
  })
  app.post('/api/command', async (req, res) => {
    const body = request.parse(req.body)
    const feature = required(body.command)
    if (feature && !allowed(feature, grants))
      throw new Problem(403, 'Feature unavailable.')
    res.json(
      await authorized(req, async (db, id) => {
        await dispatch(db, id, body.revision, body.command)
        return payload(db, id)
      }),
    )
  })
  app.post('/api/connect', async (req, res) => {
    const op = z
      .discriminatedUnion('action', [
        z.strictObject({
          action: z.enum(['accept', 'decline']),
          code: z.string().trim().length(43),
        }),
        z.strictObject({
          action: z.literal('disconnect'),
          space: z.string().uuid(),
        }),
        z.strictObject({ action: z.enum(['invite', 'revoke']) }),
      ])
      .parse(req.body)
    res.json(
      await authorized(req, async (db, id) => {
        // Lock pairing changes in the same order for both ends. The code is a
        // short-lived bearer capability, never sent in a URL or stored in plaintext.
        await db.query('SELECT pg_advisory_xact_lock(120001)')
        const {
          rows: [a],
        } = await db.query(
          'SELECT partner,space FROM accounts WHERE id=$1 FOR UPDATE',
          [id],
        )
        let code: string | undefined
        if (op.action === 'disconnect') {
          if (!a.partner || a.space !== op.space)
            throw new Problem(
              409,
              'Connection changed. Refresh before disconnecting.',
            )
          await db.query(
            `UPDATE accounts SET partner=null,space=gen_random_uuid(),revision=revision+1,start_date=date_trunc('month',current_date)::date WHERE id IN ($1,$2)`,
            [id, a.partner],
          )
        } else if (a.partner) throw new Problem(409, 'Already connected.')
        else if (op.action === 'accept' || op.action === 'decline') {
          const {
            rows: [partner],
          } = await db.query(
            'SELECT id,program_version,start_date::text AS start FROM accounts WHERE invite_digest=$1 AND invite_expires>now() AND partner IS NULL AND id<>$2 FOR UPDATE',
            [digest(op.code), id],
          )
          if (!partner) throw new Problem(422, 'Invalid or expired invitation.')
          if (op.action === 'decline') {
            await db.query(
              'UPDATE accounts SET invite_digest=null,invite_expires=null,revision=revision+1 WHERE id=$1',
              [partner.id],
            )
          } else
            await db.query(
              `UPDATE accounts SET partner=CASE WHEN id=$1 THEN $2::uuid ELSE $1::uuid END, invite_digest=null,invite_expires=null,revision=revision+1,start_date=$3,program_version=$4 WHERE id IN ($1,$2)`,
              [id, partner.id, partner.start, partner.program_version],
            )
        } else {
          if (op.action === 'invite') code = random()
          await db.query(
            "UPDATE accounts SET invite_digest=$2,invite_expires=CASE WHEN $2::text IS NULL THEN null ELSE now()+interval '24 hours' END,revision=revision+1 WHERE id=$1",
            [id, code ? digest(code) : null],
          )
        }
        return { ...(await payload(db, id)), code }
      }),
    )
  })
  app.post('/api/ai', async (req, res) => {
    if (
      !allowed(req.body?.task === 'ideas' ? 'ideas.ai' : 'planning.ai', grants)
    )
      throw new Problem(403, 'Feature unavailable.')
    res.json(await aiRoute(req.body, (fn) => authorized(req, fn)))
  })
  app.use(express.static('dist', { dotfiles: 'deny' }))
  app.use(
    (
      err: unknown,
      _req: Request,
      res: Response,
      _next: express.NextFunction,
    ) => {
      if (err instanceof Problem)
        res.status(err.status).json({ error: err.message })
      else if (err instanceof z.ZodError || err instanceof SyntaxError)
        res.status(400).json({ error: 'Check your entries and try again.' })
      else res.status(500).json({ error: 'Unable to complete this request.' })
    },
  )
  return app
}
