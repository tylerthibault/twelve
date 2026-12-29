import { readFile } from 'node:fs/promises'
import pg from 'pg'
import { migrate, transaction, verifyRole } from './db.ts'
import { runtimePassword } from './runtime.ts'

async function bootstrap() {
  const password = runtimePassword()
  const admin = (
    await readFile(
      process.env.TWELVE_ADMIN_FILE || '/run/twelve-admin/password',
      'utf8',
    )
  ).trim()
  if (!/^[a-f0-9]{96}$/.test(admin) || admin === password)
    throw Error('Check the admin volume and application password.')
  const base = {
    host: process.env.TWELVE_DB_HOST || 'db',
    port: Number(process.env.TWELVE_DB_PORT || 5432),
    database: 'twelve',
    connectionTimeoutMillis: 5000,
    max: 1,
  }
  const owner = new pg.Pool({ ...base, user: 'postgres', password: admin })
  try {
    await transaction(owner, async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(121212)')
      const roles = await db.query(
        "SELECT rolname,rolcanlogin,rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,rolreplication,rolinherit FROM pg_roles WHERE rolname IN ('twelve_app','twelve_runtime')",
      )
      for (const r of roles.rows) {
        if (
          r.rolsuper ||
          r.rolbypassrls ||
          r.rolcreatedb ||
          r.rolcreaterole ||
          r.rolreplication ||
          !r.rolinherit ||
          r.rolcanlogin !== (r.rolname === 'twelve_app')
        )
          throw Error(
            'Unexpected database role privileges. Refusing to continue.',
          )
      }
      const memberships = await db.query(
        `SELECT 1 FROM pg_auth_members m JOIN pg_roles child ON child.oid=m.member JOIN pg_roles parent ON parent.oid=m.roleid WHERE child.rolname IN ('twelve_runtime','twelve_app') AND (child.rolname <> 'twelve_app' OR parent.rolname <> 'twelve_runtime' OR m.admin_option)`,
      )
      if (memberships.rowCount)
        throw Error('Unexpected database role membership.')
      if (!roles.rows.some((r) => r.rolname === 'twelve_app')) {
        await db.query("SET LOCAL password_encryption='scram-sha-256'")
        await db.query(
          'CREATE ROLE twelve_app LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ' +
            pg.escapeLiteral(password),
        )
      }
    })
    // Prove the saved credential still matches before applying any pending DDL.
    const runtime = new pg.Pool({ ...base, user: 'twelve_app', password })
    try {
      await runtime.query('SELECT 1')
      await migrate(owner)
      await owner.query('GRANT twelve_runtime TO twelve_app')
      await verifyRole(runtime)
      await runtime.query('SELECT 1 FROM journals LIMIT 0')
      console.log('Twelve migrations and runtime access verified.')
    } finally {
      await runtime.end()
    }
  } finally {
    await owner.end()
  }
}
bootstrap().catch((error) => {
  // A PostgreSQL exception may include SQL. Never log queries or passwords.
  console.error(
    'Twelve bootstrap failed. Check the two persistent volumes, login, and migration state.',
    error.code ?? 'configuration error',
  )
  process.exitCode = 1
})
