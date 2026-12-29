import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed, view, suggest, act, startPlan, prepare } from '../src/domain.ts'
import { occasions, reminderDays } from '../src/preferences.ts'
import { required, allowed, freeFeatures } from '../src/features.ts'
test('optional private occasions adapt dates, no-cost filters gift prompts', () => {
  const prefs = { birthday: '02-29', anniversary: '02-03', budget: '0' }
  const state = act(seed('2027-01-01', true), 'Alex', {
    type: 'preferences',
    prefs,
  })
  const v = view(state, 'Alex')
  assert.equal(occasions('2027-02-01', prefs)[0].date, '2027-02-28')
  assert.equal(occasions('2028-02-01', prefs)[0].date, '2028-02-29')
  assert.equal(occasions('2027-03-01', prefs).length, 0)
  assert(!suggest(v, 2).some((x) => x.kind === 'Gift'))
  assert(!JSON.stringify(view(state, 'Sam')).includes('02-29'))
  assert.throws(() =>
    act(state, 'Alex', {
      type: 'preferences',
      prefs: { ...prefs, birthday: '04-31' },
    }),
  )
})
test('only unfinished actionable tasks and delivery days generate reminders', () => {
  const p = startPlan(0, 'Private card', 'Gift', '2027-05-20')
  p.tasks = prepare(p)
  assert.deepEqual(reminderDays([p]), ['2027-05-19', '2027-05-20'])
  p.tasks[0].done = true
  assert.deepEqual(reminderDays([p]), ['2027-05-20'])
  for (const changes of [
    { paused: true },
    { given: '2027-05-20' },
    { review: '2027-05-02' },
  ])
    assert.deepEqual(reminderDays([{ ...p, ...changes }]), [])
})
test('all capabilities free, grants can deny creation without blocking data removal', () => {
  assert(Object.values(freeFeatures).every(Boolean))
  const key = required({ type: 'preferences', prefs: {} })!
  assert.equal(key, 'planning.preferences')
  assert(!allowed(key, {}))
  assert(!required({ type: 'forget', id: 'fixture1' }))
  assert(!required({ type: 'respond', id: 'fixture2' }))
})
