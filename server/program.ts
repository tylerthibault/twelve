import { readFile } from 'node:fs/promises'
import { poolFor, transaction } from './db.ts'
import { manage } from './catalog.ts'
const [operation, key, file] = process.argv.slice(2)
const pool = poolFor(process.env.EDITOR_DATABASE_URL)
try {
  const input =
    operation === 'save' ? JSON.parse(await readFile(file, 'utf8')) : undefined
  const result = await transaction(pool, async (db) => {
    await db.query('SET LOCAL ROLE twelve_editor')
    return manage(db, operation, key, input)
  })
  console.log(JSON.stringify(result, null, 2))
} catch {
  console.error(
    'Cannot process program. Check the editor login, command, draft name and twelve complete steps.',
  )
  process.exitCode = 1
} finally {
  await pool.end()
}
