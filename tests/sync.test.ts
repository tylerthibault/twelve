import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed, view, startPlan, today } from '../src/domain.ts'
import { unchanged } from '../src/sync.ts'
test('retry private edits across acceptance but never overwrite another edit', () => {
  const before = view(seed(today(), false), 'Alex')
  const plan = startPlan(0, 'Quiet evening', 'Act of care', today())
  before.own.plans.push(plan)
  const after = structuredClone(before)
  after.connection = 'linked'
  after.partner = {}
  const edit = { type: 'save' as const, plan: { ...plan, ready: true } }
  assert(unchanged(before, after, edit))
  after.own.plans[0].title = 'Changed in another session'
  assert(!unchanged(before, after, edit))
  assert(!unchanged(before, { ...before, user: 'Sam' }, edit))
  assert(
    !unchanged(before, after, {
      type: 'reveal',
      id: plan.id,
      summary: 'Private',
    }),
  )
})
