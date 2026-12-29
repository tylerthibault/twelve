import pg from 'pg'
import { poolFor } from './db.ts'

export function runtimePassword() {
  const value = process.env.TWELVE_DB_PASSWORD
  if (!value || !/^[A-Za-z0-9]{32,128}$/.test(value))
    throw Error(
      'Set SERVICE_PASSWORD_64_TWELVE to a stable alphanumeric password of at least 32 characters.',
    )
  return value
}
// Compose sets only the restricted login credential for the web service.
// A standalone deployment continues to accept DATABASE_URL.
export function runtimePool() {
  if (process.env.TWELVE_DB_PASSWORD === undefined)
    return poolFor(process.env.DATABASE_URL)
  return new pg.Pool({
    host: process.env.TWELVE_DB_HOST || 'db',
    port: Number(process.env.TWELVE_DB_PORT || 5432),
    user: 'twelve_app',
    password: runtimePassword(),
    database: 'twelve',
    max: 10,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  })
}
