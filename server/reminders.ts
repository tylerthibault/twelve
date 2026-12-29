import type { Pool } from 'pg'
import { z } from 'zod'
import { transaction, Problem, type Db } from './db.ts'
import { reminderDays } from '../src/preferences.ts'
import type { Plan } from '../src/domain.ts'
export const optIn = z.discriminatedUnion('enabled', [
  z.strictObject({ enabled: z.literal(false) }),
  z.strictObject({
    enabled: z.literal(true),
    token: z
      .string()
      .regex(/^(Exponent|Expo)PushToken\[[A-Za-z0-9_-]{10,190}\]$/),
    zone: z.string().min(1).max(80),
  }),
])
export async function schedule(db: Db, id: string, plans: Plan[]) {
  const days = reminderDays(plans)
  await db.query(
    "DELETE FROM reminder_jobs WHERE owner_id=$1 AND state IN ('pending','claimed') AND local_day<>ALL($2::date[])",
    [id, days],
  )
  await db.query(
    `INSERT INTO reminder_jobs(owner_id,local_day,due_at)
 SELECT d.owner_id,x.day,(x.day+time '09:00') AT TIME ZONE d.zone
 FROM reminder_devices d CROSS JOIN unnest($2::date[]) x(day)
 WHERE d.owner_id=$1 AND x.day>=(now() AT TIME ZONE d.zone)::date
 ON CONFLICT DO NOTHING`,
    [id, days],
  )
}
export async function preference(
  db: Db,
  id: string,
  session: string,
  space: string,
  plans: Plan[],
  d: z.infer<typeof optIn>,
) {
  await db.query('DELETE FROM reminder_devices WHERE owner_id=$1', [id])
  if (!d.enabled) return
  const zone = await db.query('SELECT 1 FROM pg_timezone_names WHERE name=$1', [
    d.zone,
  ])
  if (!zone.rowCount) throw new Problem(422, 'Choose a supported time zone.')
  const added = await db.query(
    'INSERT INTO reminder_devices VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
    [id, session, space, d.token, d.zone],
  )
  if (!added.rowCount) throw new Problem(409, 'Unable to enable this device.')
  await schedule(db, id, plans)
}
export type Push = (payload: {
  to: string
  title: string
  body: string
}) => Promise<void>
export function expoPush(): Push | undefined {
  const key = process.env.EXPO_PUSH_ACCESS_TOKEN
  if (!key || process.env.PUSH_ENABLED !== 'true') return
  return async (payload) => {
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    if (!r.ok || (await r.json()).data?.status !== 'ok')
      throw Error('Push not acknowledged')
  }
}
// Claim durably before network I/O. Uncertain deliveries never auto-retry.
export async function drain(
  pool: Pool,
  send: Push,
  clock = new Date().toISOString(),
) {
  await pool.query(
    'DELETE FROM reminder_devices d USING sessions s WHERE d.session_digest=s.digest AND s.expires<=now()',
  )
  const { rows } = await pool.query(
    `WITH due AS (
 SELECT j.owner_id,j.local_day FROM reminder_jobs j
 JOIN reminder_devices d USING(owner_id)
 JOIN accounts a ON a.id=d.owner_id AND a.space=d.space
 JOIN sessions s ON s.digest=d.session_digest AND s.owner_id=d.owner_id
 WHERE j.state='pending' AND j.due_at<=$1::timestamptz AND s.expires>now()
 AND j.local_day=($1::timestamptz AT TIME ZONE d.zone)::date
 ORDER BY j.due_at LIMIT 20 FOR UPDATE OF j SKIP LOCKED)
 UPDATE reminder_jobs j SET state='claimed' FROM due
 WHERE j.owner_id=due.owner_id AND j.local_day=due.local_day
 RETURNING j.owner_id,j.local_day::text`,
    [clock],
  )
  for (const row of rows)
    await transaction(pool, async (db) => {
      const args = [row.owner_id, row.local_day]
      const {
        rows: [device],
      } = await db.query(
        `SELECT d.token FROM reminder_devices d
  JOIN reminder_jobs j USING(owner_id)
  JOIN sessions s ON s.digest=d.session_digest AND s.owner_id=d.owner_id
  JOIN accounts a ON a.id=d.owner_id AND a.space=d.space
  WHERE d.owner_id=$1 AND j.local_day=$2 AND j.state='claimed' AND s.expires>now()
  FOR UPDATE OF d,j`,
        args,
      )
      if (!device) return
      let state = 'sent'
      try {
        await send({
          to: device.token,
          title: 'Twelve',
          body: 'Take a moment to check in.',
        })
      } catch {
        state = 'uncertain'
      }
      await db.query(
        'UPDATE reminder_jobs SET state=$3 WHERE owner_id=$1 AND local_day=$2',
        [...args, state],
      )
    })
}
