import { allowed, required } from '../src/features.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  seed,
  view,
  act,
  prepare,
  shift,
  validDate,
  slotDate,
  current,
  suggest,
  startPlan,
  program,
} from '../src/domain.ts'

const now = '2026-12-28'
test('rolling months and date arithmetic are calendar based', () => {
  assert.equal(slotDate(now, 2), '2027-02-01')
  assert.equal(current(now, '2027-02-01'), 2)
  assert.equal(current(now, '2029-01-01'), 11)
  assert.equal(shift('2028-03-01', -1), '2028-02-29')
  assert.equal(validDate('2026-02-29'), false)
  assert.equal(program.steps.length, 12)
})
test('private by default, including after giving, with recipient-only feedback', () => {
  let s = seed(now, true)
  const p = s.people.Alex.plans.find((p) => !p.given)!
  assert.ok(p)
  assert.throws(() => act(s, 'Sam', { type: 'give', id: p.id, date: now }))
  assert.throws(() =>
    act(s, 'Alex', { type: 'reveal', id: p.id, summary: 'A quiet afternoon' }),
  )
  s = act(s, 'Alex', { type: 'give', id: p.id, date: now })
  assert.ok(!JSON.stringify(view(s, 'Sam')).includes(p.title))
  const feedback = {
    rating: 4,
    note: 'I loved the quiet',
    share: true,
    learn: true,
  }
  assert.throws(() => act(s, 'Sam', { type: 'respond', id: p.id, feedback }))
  s = act(s, 'Alex', { type: 'reveal', id: p.id, summary: 'A quiet afternoon' })
  assert.ok(JSON.stringify(view(s, 'Sam')).includes('A quiet afternoon'))
  assert.ok(!JSON.stringify(view(s, 'Sam')).includes(p.title))
  assert.throws(() => act(s, 'Alex', { type: 'respond', id: p.id, feedback }))
  s = act(s, 'Sam', { type: 'respond', id: p.id, feedback })
  assert.ok(JSON.stringify(suggest(view(s, 'Alex'), 2)).includes(feedback.note))
  s = act(s, 'Sam', {
    type: 'respond',
    id: p.id,
    feedback: { ...feedback, share: false },
  })
  assert.ok(!JSON.stringify(view(s, 'Alex')).includes(feedback.note))
  s = act(s, 'Sam', { type: 'respond', id: p.id, feedback: undefined })
  assert.equal(
    view(s, 'Sam').received.find((r) => r.id === p.id)?.feedback,
    undefined,
  )
})
test('connection consent and revocation govern shared data', () => {
  let s = seed(now, false)
  assert.equal(view(s, 'Sam').partner, undefined)
  s = act(s, 'Alex', { type: 'invite' })
  assert.throws(() => act(s, 'Alex', { type: 'accept' }))
  s = act(s, 'Sam', { type: 'accept' })
  assert.deepEqual(view(s, 'Sam').partner, {})
  s = act(s, 'Alex', { type: 'disconnect' })
  assert.equal(view(s, 'Sam').partner, undefined)
})
test('complex plans have lead times, dependencies, editable dates and preserved history', () => {
  const p = startPlan(3, 'Dinner with friends', 'Experience', '2027-03-12')
  const steps = prepare(p)
  assert.ok(
    steps.length >
      prepare(startPlan(3, 'Coffee card', 'Gift', '2027-03-12')).length,
  )
  assert.ok(steps.some((t) => t.after))
  assert.equal(steps.at(-1)?.due, p.target)
  const s = seed(now, true)
  const old = s.people.Alex.plans.find((p) => !p.given)!
  const id = old.id
  const tasks = old.tasks.map((t, i) => ({ ...t, done: i === 0 }))
  const next = act(s, 'Alex', { type: 'save', plan: { ...old, tasks } })
  const moved = act(next, 'Alex', {
    type: 'move',
    id,
    date: shift(old.target, 7),
  })
  const result = moved.people.Alex.plans.find((p) => p.id === id)!
  assert.equal(result.tasks[0].due, tasks[0].due)
  assert.equal(result.tasks[1].due, shift(tasks[1].due, 7))
  assert.equal(old.target, shift(result.target, -7))
})

test('working memory uses current, authorized inputs and leaves history intact', () => {
  let s = seed(now, true)
  const note = s.people.Alex.notes[0]
  const previous = s.people.Alex.plans.filter((p) => p.given)
  const ideas = () => JSON.stringify(suggest(view(s, 'Alex'), 2))
  assert.ok(ideas().includes(note.body))
  s = act(s, 'Alex', { type: 'note', note: { ...note, active: false } })
  assert.ok(!ideas().includes(note.body))
  s = act(s, 'Sam', {
    type: 'profile',
    profile: { Interests: 'New interest' },
    share: [],
  })
  assert.ok(!ideas().includes('New interest'))
  assert.deepEqual(
    s.people.Alex.plans.filter((p) => p.given),
    previous,
  )
})
test('free feature policy can simulate denials without gating revocations', () => {
  const key = required({
    type: 'save',
    plan: startPlan(2, 'Tea', 'Gift', now),
  })!
  assert.ok(allowed(key))
  assert.equal(allowed(key, {}), false)
  assert.equal(required({ type: 'forget', id: 'something' }), undefined)
  assert.equal(required({ type: 'respond', id: 'something' }), undefined)
})
test('does not silently double-book months or finish blocked tasks', () => {
  const s = seed(now, false)
  const plan = startPlan(3, 'Quiet evening', 'Experience', now)
  plan.tasks = prepare(plan)
  const saved = act(s, 'Alex', { type: 'save', plan })
  assert.throws(() =>
    act(saved, 'Alex', { type: 'save', plan: { ...plan, id: 'secondplan' } }),
  )
  assert.throws(() =>
    act(saved, 'Alex', {
      type: 'save',
      plan: {
        ...plan,
        tasks: plan.tasks.map((t, i) => ({ ...t, done: i === 1 })),
      },
    }),
  )
})
