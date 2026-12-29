import pg from 'pg'
import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
export type Db = pg.PoolClient
export class Problem extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
export function poolFor(url?: string) {
  if (!url) throw Error('Database URL is required')
  return new pg.Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  })
}
export async function transaction<T>(
  pool: pg.Pool,
  fn: (db: Db) => Promise<T>,
) {
  const db = await pool.connect()
  try {
    await db.query('BEGIN')
    const result = await fn(db)
    await db.query('COMMIT')
    return result
  } catch (err) {
    await db.query('ROLLBACK')
    throw err
  } finally {
    db.release()
  }
}
export async function migrate(pool: pg.Pool) {
  await transaction(pool, async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(121212)')
    await db.query(
      'CREATE TABLE IF NOT EXISTS schema_versions(name text PRIMARY KEY, hash text NOT NULL, applied_at timestamptz DEFAULT now())',
    )
    const folder = new URL('../migrations/', import.meta.url)
    for (const name of (await readdir(folder))
      .filter((n) => n.endsWith('.sql'))
      .sort()) {
      const sql = await readFile(new URL(name, folder), 'utf8')
      const hash = createHash('sha256').update(sql).digest('hex')
      const { rows } = await db.query(
        'SELECT hash FROM schema_versions WHERE name=$1',
        [name],
      )
      if (rows.length) {
        if (rows[0].hash !== hash) throw Error('Migration changed: ' + name)
        continue
      }
      await db.query(sql)
      await db.query('INSERT INTO schema_versions(name,hash) VALUES ($1,$2)', [
        name,
        hash,
      ])
    }
  })
}
export async function verifyRole(pool: pg.Pool) {
  const { rows } = await pool.query(
    `SELECT rolsuper OR rolbypassrls OR pg_has_role(current_user,c.relowner,'MEMBER') OR NOT c.relrowsecurity AS unsafe FROM pg_roles r JOIN pg_class c ON c.oid='journals'::regclass WHERE rolname=current_user`,
  )
  if (!rows.length || rows[0].unsafe)
    throw Error('Use a non-owner runtime login without elevated privileges')
}
