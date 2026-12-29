import { drain } from './reminders.ts'
import { freeFeatures } from '../src/features.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { poolFor, verifyRole, transaction, type Db } from './db.ts'
import { createApp } from './api.ts'
import { aiRoute, type Provider } from './ai.ts'
import { startPlan, today } from '../src/domain.ts'

test('API with two partners and an outsider on a disposable database', async (t) => {
  const url = process.env.TEST_DATABASE_URL
  if (!url || !new URL(url).pathname.endsWith('_test'))
    throw Error('Set TEST_DATABASE_URL to an isolated *_test database')
  const pool = poolFor(url)
  await verifyRole(pool)
  process.env.ALLOW_REGISTRATION = 'true'
  delete process.env.AI_ENABLED
  const box: { to: string; purpose: string; code: string }[] = []
  const delivery = async (item: (typeof box)[number]) => {
    box.push(item)
  }
  const policy = { ...freeFeatures }
  const http = createApp(
    pool,
    'http://localhost:4000',
    delivery,
    policy,
    true,
  ).listen(0, '127.0.0.1')
  t.after(async () => {
    http.close()
    await pool.end()
  })
  await once(http, 'listening')
  const address = http.address()
  assert.ok(address && typeof address === 'object')
  const base = 'http://127.0.0.1:' + address.port + '/api/'
  const call = async (
    path: string,
    token = '',
    data?: object,
    status = 200,
  ) => {
    const r = await fetch(base + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        'x-twelve': '1',
        'x-twelve-native': '1',
        authorization: 'Bearer ' + token,
        'content-type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
    })
    const json = await r.json()
    assert.equal(r.status, status, path + ' ' + (json.error || ''))
    assert.equal(r.headers.get('cache-control'), 'no-store')
    return json
  }
  const credentials = () => ({
    email: randomUUID() + '@example.invalid',
    password: randomUUID(),
  })
  const login = credentials()
  const a = (await call('register', '', { ...login, name: 'Alex' })).token
  const b = (await call('register', '', { ...credentials(), name: 'Sam' }))
    .token
  const c = (await call('register', '', { ...credentials(), name: 'Taylor' }))
    .token
  await call('me', '', undefined, 401)
  await call('login', '', { ...login, password: randomUUID() }, 401)
  const token = (await call('login', '', login)).token
  const aid = (await call('me', a)).scope.user
  assert.equal((await call('me', token)).scope.user, aid)
  async function command(user: string, op: object, status = 200) {
    const { revision } = await call('me', user)
    return call('command', user, { revision, command: op }, status)
  }
  await command(a, {
    type: 'profile',
    profile: { Interests: 'Pottery', 'Things to avoid': 'private answer' },
    share: ['Interests'],
  })
  await command(a, {
    type: 'note',
    note: {
      id: 'abcdefghijk',
      body: 'secret observation',
      date: today(),
      idea: false,
      active: true,
    },
  })
  const plan = startPlan(
    0,
    'unrevealed surprise',
    'Gift',
    new Date().toISOString().slice(0, 10),
  )
  await command(a, { type: 'save', plan })
  const enable = {
    enabled: true,
    token: 'ExpoPushToken[exampleDevice0123456789]',
    zone: 'UTC',
  }
  policy['reminders.push'] = false
  await call('reminders', a, enable, 403)
  policy['reminders.push'] = true
  await call('reminders', a, enable)
  assert(!(await call('me', b)).pushEnabled)
  assert(!JSON.stringify(await call('me', a)).includes(enable.token))
  const sent: unknown[] = []
  const clock = new Date().toISOString().slice(0, 10) + 'T20:00:00Z'
  await drain(
    pool,
    async (payload) => {
      sent.push(payload)
    },
    clock,
  )
  await drain(
    pool,
    async (payload) => {
      sent.push(payload)
    },
    clock,
  )
  assert.equal(sent.length, 1)
  assert.doesNotMatch(
    JSON.stringify(sent),
    /unrevealed|surprise|secret observation|Pottery/,
  )
  await call('reminders', a, { enabled: false })
  assert.equal(
    (await pool.query('SELECT 1 FROM reminder_jobs WHERE owner_id=$1', [aid]))
      .rowCount,
    0,
  )
  policy['journey.plan'] = false
  await command(a, { type: 'save', plan }, 403)
  assert.equal((await call('me', a)).scope.own.plans[0].id, plan.id)
  policy['journey.plan'] = true
  const pre = (await call('me', b)).scope
  const d = { space: pre.space, profile: { Interests: 'Just a draft' } }
  await call('draft', a, d, 409)
  await call('draft', b, d)
  await call('draft', b, d, 409)
  assert.deepEqual((await call('me', b)).scope.own.draft, d.profile)
  const invitation = async () =>
    (await call('connect', a, { action: 'invite' })).code
  const declined = await invitation()
  await call('connect', b, { action: 'decline', code: declined })
  await call('connect', c, { action: 'accept', code: declined }, 422)
  const revoked = await invitation()
  await call('connect', a, { action: 'revoke' })
  await call('connect', b, { action: 'accept', code: revoked }, 422)
  const expired = await invitation()
  await pool.query(
    "UPDATE accounts SET invite_expires=now()-interval '1 minute' WHERE id=$1",
    [aid],
  )
  await call('connect', b, { action: 'accept', code: expired }, 422)
  const { code } = await call('connect', a, { action: 'invite' })
  await call('connect', a, { action: 'accept', code }, 422)
  await call('connect', b, { action: 'accept', code })
  await call('connect', c, { action: 'accept', code }, 422)
  const bs = await call('me', b)
  assert.deepEqual(bs.scope.partner, { Interests: 'Pottery' })
  assert.doesNotMatch(
    JSON.stringify(bs),
    /private answer|secret observation|unrevealed surprise/,
  )
  assert.ok(!(await call('me', c)).scope.partner)
  await command(b, { type: 'give', id: plan.id, date: today() }, 422)
  await command(a, { type: 'give', id: plan.id, date: today() })
  const response = {
    type: 'respond',
    id: plan.id,
    feedback: { rating: 4, share: true, note: 'Lovely', learn: true },
  }
  await command(b, response, 422)
  await command(a, { type: 'reveal', id: plan.id, summary: 'Time together' })
  assert.equal((await call('me', b)).scope.received[0].summary, 'Time together')
  await command(a, response, 422)
  await command(b, response)
  assert.equal((await call('me', a)).scope.sent[0].feedback.note, 'Lovely')
  await command(b, { type: 'respond', id: plan.id })
  assert.ok(!(await call('me', a)).scope.sent[0].feedback)
  await command(a, {
    type: 'profile',
    profile: { Interests: 'Pottery' },
    share: [],
  })
  assert.deepEqual((await call('me', b)).scope.partner, {})
  await call(
    'command',
    a,
    { revision: 0, command: { type: 'skip', slot: 3 } },
    409,
  )
  const input = {
    requestId: randomUUID(),
    task: 'ideas',
    slot: 1,
    consent: true,
    revision: (await call('me', a)).revision,
  }
  await call('ai', a, input, 503)
  const asA = <T>(fn: (db: Db, id: string) => Promise<T>) =>
    transaction(pool, async (db) => {
      await db.query("SELECT set_config('twelve.viewer',$1,true)", [aid])
      return fn(db, aid)
    })
  assert.equal((await pool.query('SELECT * FROM journals')).rowCount, 0)
  assert.equal(
    await asA(
      async (db) =>
        (await db.query('SELECT * FROM journals WHERE owner_id<>$1', [aid]))
          .rowCount,
    ),
    0,
  )
  // Tests use dependency injection exclusively. Never send provider traffic.
  Object.assign(process.env, {
    AI_ENABLED: 'true',
    TWELVE_MODEL: 'test',
    OPENAI_API_KEY: 'fixture',
    AI_USER_MONTHLY_MICROS: '9000',
    AI_TOTAL_MONTHLY_MICROS: '1000000',
    AI_INPUT_MICROS_PER_TOKEN: '1',
    AI_OUTPUT_MICROS_PER_TOKEN: '5',
  })
  let calls = 0
  const fake: Provider = {
    generate: async (text) => {
      assert.ok(text.includes('secret observation'))
      calls++
      return {
        input: 200,
        output: 20,
        cached: 40,
        data: { ideas: [], questions: [] },
      }
    },
  }
  await assert.rejects(
    () => aiRoute({ ...input, revision: input.revision - 1 }, asA, fake),
    /Details changed/,
  )
  await assert.rejects(() => aiRoute({ ...input, consent: false }, asA, fake))
  await aiRoute(input, asA, fake)
  await assert.rejects(() => aiRoute(input, asA, fake), /Already requested/)
  process.env.AI_USER_MONTHLY_MICROS = '10'
  await assert.rejects(
    () => aiRoute({ ...input, requestId: randomUUID() }, asA, fake),
    /allowance/,
  )
  assert.equal(calls, 1)
  assert.equal(
    await asA(
      async (db) =>
        (await db.query('SELECT estimated_micros FROM ai_usage')).rows[0]
          .estimated_micros,
    ),
    '300',
  )
  process.env.AI_USER_MONTHLY_MICROS = '9000'
  const badId = randomUUID()
  await assert.rejects(
    aiRoute({ ...input, requestId: badId }, asA, {
      generate: async () => ({
        input: 30,
        output: 12,
        cached: 0,
        data: { ideas: [{ kind: 'Bogus' }] },
      }),
    }),
    /Could not verify/,
  )
  assert.equal(
    await asA(
      async (db) =>
        (
          await db.query('SELECT status FROM ai_usage WHERE request_id=$1', [
            badId,
          ])
        ).rows[0].status,
    ),
    'uncertain',
  )
  await call('reminders', a, enable)
  await call('connect', a, { action: 'disconnect', space: randomUUID() }, 409)
  assert.ok((await call('me', b)).scope.partner)
  await call('connect', a, {
    action: 'disconnect',
    space: (await call('me', a)).scope.space,
  })
  assert.equal((await call('me', a)).pushEnabled, false)
  assert.ok(!(await call('me', b)).scope.partner)
  assert.equal((await call('me', b)).scope.received.length, 0)
  await command(b, response, 422)
  await call('logout', a, {})
  await call('me', a, undefined, 401)
  const owner = (await call('login', '', login)).token
  await call('account/verify', owner, {})
  const confirm = box.at(-1)!
  assert.equal(confirm.to, login.email)
  await call('account/confirm', c, { code: confirm.code }, 422)
  await call('account/confirm', owner, { code: confirm.code })
  await call('account/confirm', owner, { code: confirm.code }, 422)
  assert.equal((await call('me', owner)).verified, true)
  await call('recover', '', { email: login.email })
  const expiredReset = box.at(-1)!.code
  await pool.query(
    "UPDATE account_tokens SET expires=now()-interval '1 hour' WHERE owner_id=$1",
    [aid],
  )
  const password = randomUUID()
  await call('reset', '', { code: expiredReset, password }, 422)
  await call('recover', '', { email: login.email })
  const reset = { code: box.at(-1)!.code, password }
  await call('reset', '', reset)
  await call('reset', '', reset, 422)
  await call('me', owner, undefined, 401)
  await call('me', token, undefined, 401)
  await call('login', '', login, 401)
  const fresh = (await call('login', '', { email: login.email, password }))
    .token
  await call('account/export', fresh, { password: randomUUID() }, 403)
  const exported = await call('account/export', fresh, { password })
  assert.match(JSON.stringify(exported), /secret observation/)
  assert.doesNotMatch(
    JSON.stringify(exported),
    /Lovely|password_hash|invite_digest|Just a draft/,
  )
  await call('account/delete', fresh, { password }, 400)
  await call(
    'account/delete',
    fresh,
    { password: randomUUID(), confirmation: 'DELETE' },
    403,
  )
  await call('connect', b, {
    action: 'accept',
    code: (await call('connect', fresh, { action: 'invite' })).code,
  })
  assert.deepEqual((await call('me', b)).scope.received, [])
  await call('account/delete', fresh, { password, confirmation: 'DELETE' })
  await call('me', fresh, undefined, 401)
  assert.equal((await call('me', b)).scope.partner, undefined)
  assert.equal(
    (await pool.query('SELECT id FROM accounts WHERE id=$1', [aid])).rowCount,
    0,
  )
})
