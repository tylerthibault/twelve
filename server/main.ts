import { drain, expoPush } from './reminders.ts'
import { runtimePool } from './runtime.ts'
import { createApp } from './api.ts'
import { poolFor, migrate, verifyRole } from './db.ts'
if (process.argv[2] === 'migrate') {
  const pool = poolFor(process.env.MIGRATION_DATABASE_URL)
  try {
    await migrate(pool)
  } finally {
    await pool.end()
  }
} else {
  const pool = runtimePool()
  await verifyRole(pool)
  const port = Number(process.env.PORT || 4000)
  if (process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN)
    throw Error('APP_ORIGIN is required in production')
  const app = createApp(
    pool,
    process.env.APP_ORIGIN || 'http://localhost:' + port,
  )
  const server = app.listen(port, process.env.HOST || '127.0.0.1', () =>
    console.log('Twelve API listening on port ' + port),
  )
  const send = expoPush()
  let active = false
  const timer = send
    ? setInterval(async () => {
        if (active) return
        active = true
        try {
          await drain(pool, send)
        } catch {
          console.error('Reminder check failed.')
        } finally {
          active = false
        }
      }, 60000)
    : undefined
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      clearInterval(timer)
      server.close(() => pool.end())
    })
}
