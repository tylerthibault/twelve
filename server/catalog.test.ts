import { test } from 'node:test'
import assert from 'node:assert/strict'
import { program } from '../src/domain.ts'
import { manage } from './catalog.ts'
import { poolFor, transaction } from './db.ts'
import { loadSpace } from './workspace.ts'
test('editor publishes immutable versions without access to participants, old enrollment stays pinned', async (t) => {
  const url = process.env.MIGRATION_DATABASE_URL
  if (!url || !new URL(url).pathname.endsWith('_test'))
    throw Error('Isolated owner test URL required')
  const pool = poolFor(url)
  t.after(() => pool.end())
  const input = {
    id: 'test-year',
    name: 'A second edition',
    steps: program.steps,
  }
  await assert.rejects(
    transaction(pool, async (db) => {
      await db.query('SET LOCAL ROLE twelve_editor')
      await db.query('SELECT email FROM accounts')
    }),
    { code: '42501' },
  )
  await assert.rejects(
    transaction(pool, async (db) => {
      await db.query('SET LOCAL ROLE twelve_runtime')
      await manage(db, 'save', 'next', input)
    }),
    { code: '42501' },
  )
  await assert.rejects(
    transaction(pool, async (db) => {
      await db.query('SET LOCAL ROLE twelve_editor')
      await db.query("UPDATE program_versions SET content='{}'")
    }),
    { code: '42501' },
  )
  await assert.rejects(
    transaction(pool, async (db) => {
      const add = async (email: string) =>
        (
          await db.query(
            "INSERT INTO accounts(email,password_hash,display_name) VALUES($1,'fixture','Sample') RETURNING id",
            [email],
          )
        ).rows[0].id
      const before = await add('before@example.invalid')
      await db.query('SET LOCAL ROLE twelve_editor')
      await assert.rejects(manage(db, 'save', 'next', { ...input, steps: [] }))
      await manage(db, 'save', 'next', input)
      assert.deepEqual(await manage(db, 'preview', 'next'), input)
      await manage(db, 'publish', 'next')
      await db.query('RESET ROLE')
      const after = await add('after@example.invalid')
      assert.equal(
        (await loadSpace(db, before)).scope.program.name,
        program.name,
      )
      assert.equal((await loadSpace(db, after)).scope.program.name, input.name)
      throw Error('rollback-fixtures')
    }),
    /rollback-fixtures/,
  )
})
