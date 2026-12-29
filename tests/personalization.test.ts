import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  act,
  view,
  seed,
  suggest,
  prepare,
  questions,
  startPlan,
  today,
} from '../src/domain.ts'
import { context } from '../server/ai.ts'
test('missed friends get a free alternative to last month’s dinner and no private data leaves the giver', () => {
  const v = view(seed(today(), true), 'Alex')
  v.own.plans[1].title = 'Hosted dinner'
  v.own.notes[0].body = 'Sam misses friends'
  v.partner = { Interests: 'PrivateInterest' }
  const a = suggest(v, 1)[0]
  assert.equal(a.kind, 'Act of care')
  assert.match(a.title, /call/i)
  assert.doesNotMatch(a.title, /dinner/i)
  assert.match(a.why, /no cost/i)
  const outbound = JSON.stringify(
    context(v, { task: 'ideas', slot: 1, consent: true, requestId: 'fixture' }),
  )
  assert.doesNotMatch(outbound, /PrivateInterest|Hosted dinner/)
})
test('corrections and relocation preserve completed history and require logistics review', () => {
  let s = seed(today(), true)
  const old = structuredClone(s.people.Alex.plans.filter((p) => p.given))
  const n = s.people.Alex.notes[0]
  s = act(s, 'Alex', {
    type: 'note',
    note: { ...n, local: true, body: 'Revised address' },
  })
  assert.equal(s.people.Alex.notes[0].corrected, today())
  s = act(s, 'Alex', { type: 'relocate', date: today() })
  const { own } = view(s, 'Alex')
  assert.deepEqual(
    own.plans.filter((p) => p.given),
    old,
  )
  assert.equal(own.notes[0].active, false)
  assert(own.plans[0].review)
  assert.throws(() =>
    act(s, 'Alex', { type: 'give', id: own.plans[0].id, date: today() }),
  )
  assert.doesNotMatch(
    JSON.stringify(suggest(view(s, 'Alex'), 2)),
    /Revised address/,
  )
})
test('group experiences have extra logistics while simple gifts stay short', () => {
  const p = startPlan(3, 'Friends night out', 'Experience', '2027-03-12')
  assert(questions(p).includes('Reservation'))
  p.details.Reservation = 'Table for four'
  assert(
    prepare(p).some(
      (t) => t.text.includes('Table for four') && t.due < p.target,
    ),
  )
  assert.equal(
    questions(startPlan(1, 'Coffee card', 'Gift', today())).length,
    3,
  )
})
