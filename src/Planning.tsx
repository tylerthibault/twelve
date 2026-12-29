import { occasions } from './preferences'
import { allowed } from './features'
import { Assistant, type AIResponse } from './Online'
import React, { useState, useEffect } from 'react'
import { View } from 'react-native'
import {
  C,
  Button,
  Stack,
  Check,
  Chip,
  Field,
  Meta,
  Private,
  Row,
  Section,
  T,
  Title,
  Card,
  Link,
  useApp,
} from './ui'
import {
  startPlan,
  pretty,
  slotDate,
  prepare,
  today,
  shift,
  validDate,
  questions,
  suggest,
  status,
  reviewMove,
  two,
  other,
  uid,
  type Plan,
  type Kind,
  type Task,
} from './domain'

function Ideas() {
  const { v, go, slot, route } = useApp()
  const [extra, add] = useState<AIResponse['ideas']>([])
  useEffect(() => add([]), [JSON.stringify(v.own.notes)])
  const i = route.slot ?? slot
  return (
    <>
      <Title
        label={'Month ' + two(i + 1) + '   /   Inspiration'}
        hint="Local prompts drawn from shared answers and your private notes. Edit anything you choose."
      >
        Start with a detail.
      </Title>
      <Button on={() => go('Plan', { slot: i })} icon="plus">
        Create my own gesture
      </Button>
      <Assistant slot={i} onResult={(r) => add(r.ideas)} />
      {[...extra, ...suggest(v, i)].map((a, index) => (
        <Card key={index}>
          <Meta>{a.kind}</Meta>
          <T size={22} bold>
            {a.title}
          </T>
          <T color={C.sub}>{a.why}</T>
          <Row wrap>
            <Button
              tone="gold"
              on={() => go('Plan', { slot: i, kind: a.kind, title: a.title })}
            >
              Plan this
            </Button>
            <Link on={() => go('Capture', { idea: true, title: a.title })}>
              Save idea
            </Link>
          </Row>
        </Card>
      ))}
    </>
  )
}
function Tasks({
  p,
  set,
  editing,
}: {
  p: Plan
  set: (p: Plan) => void
  editing: boolean
}) {
  const { alert } = useApp()
  function edit(id: string, change: Partial<Task>) {
    const tasks = p.tasks.map((t) => (t.id === id ? { ...t, ...change } : t))
    set({ ...p, tasks, ready: p.ready && tasks.every((t) => t.done) })
  }
  return (
    <Stack>
      <Section>
        Actions · {p.tasks.filter((t) => t.done).length}/{p.tasks.length}
      </Section>
      {p.tasks.map((t, i) => {
        const parent = p.tasks.find((x) => x.id === t.after)
        return editing ? (
          <Card key={t.id}>
            <Meta>
              Step {two(i + 1)}
              {t.done ? '  /  Done' : ''}
            </Meta>
            <Field
              label="Action"
              value={t.text}
              set={(text) => edit(t.id, { text })}
            />
            <Field
              label="Due (YYYY-MM-DD)"
              value={t.due}
              set={(due) => edit(t.id, { due })}
            />
            {i > 0 && (
              <>
                <Meta>Wait for</Meta>
                <Row wrap>
                  <Chip
                    active={!parent}
                    on={() => edit(t.id, { after: undefined })}
                  >
                    None
                  </Chip>
                  {p.tasks.slice(0, i).map((x, j) => (
                    <Chip
                      key={x.id}
                      active={t.after === x.id}
                      on={() => edit(t.id, { after: x.id })}
                    >
                      {'Step ' + (j + 1)}
                    </Chip>
                  ))}
                </Row>
              </>
            )}
            {!t.done && (
              <Link
                on={() =>
                  set({
                    ...p,
                    tasks: p.tasks
                      .filter((x) => x.id !== t.id)
                      .map((x) =>
                        x.after === t.id ? { ...x, after: undefined } : x,
                      ),
                  })
                }
              >
                Remove step
              </Link>
            )}
          </Card>
        ) : (
          <View
            key={t.id}
            style={{
              borderBottomWidth: 1,
              borderColor: C.line,
              paddingBottom: 12,
            }}
          >
            <Check
              value={t.done}
              on={async () => {
                if (parent && !parent.done)
                  return alert('First complete “' + parent.text + '”.')
                if (t.done && p.tasks.some((x) => x.after === t.id && x.done))
                  return alert('Undo dependent actions first.')
                edit(t.id, { done: !t.done })
              }}
            >
              <Stack gap={4}>
                <Meta color={!t.done && t.due < today() ? C.rust : C.sub}>
                  {t.done
                    ? 'Complete'
                    : t.due < today()
                      ? 'Review date'
                      : 'Due'}{' '}
                  · {pretty(t.due)}
                </Meta>
                <T
                  bold
                  size={17}
                  style={
                    t.done
                      ? { textDecorationLine: 'line-through', color: C.sub }
                      : undefined
                  }
                >
                  {t.text}
                </T>
                {parent && !parent.done && (
                  <T size={14} color={C.sub}>
                    After {parent.text}
                  </T>
                )}
              </Stack>
            </Check>
          </View>
        )
      })}
      {editing && (
        <Button
          tone="outline"
          icon="plus"
          on={() =>
            set({
              ...p,
              ready: false,
              tasks: [
                ...p.tasks,
                { id: uid(), text: '', due: p.target, done: false },
              ],
            })
          }
        >
          Add step
        </Button>
      )}
    </Stack>
  )
}
function Editor({ old }: { old?: Plan }) {
  const { route, go, slot, v, send, alert } = useApp()
  const [review, show] = useState(false)
  const targetFor = (i: number) => {
    const date = shift(slotDate(v.start, i), 20)
    return date > today() ? date : shift(today(), 7)
  }
  const [p, set] = useState(() => {
    const i =
      route.slot ??
      [...v.program.steps.keys()].find(
        (j) => j >= slot && !v.own.plans.some((a) => a.slot === j),
      ) ??
      slot
    return (
      old ?? startPlan(i, route.title ?? '', route.kind ?? 'Gift', targetFor(i))
    )
  })
  const [base, dateBase] = useState(p.target)
  const [auto, generate] = useState(!old)
  const { top, remote } = useApp()
  const [extra, add] = useState<string[]>([])
  const fields = [...new Set([...questions(p), ...extra])]
  const busy = v.own.plans.some((a) => a.slot === p.slot && a.id !== p.id)
  function next() {
    if (!p.title.trim()) return alert('Give your gesture a short title.')
    if (!validDate(p.target)) return alert('Enter a date as YYYY-MM-DD.')
    const deadline = p.details['Booking deadline (YYYY-MM-DD)']
    if (deadline && (!validDate(deadline) || deadline > p.target))
      return alert('Check the booking deadline before delivery.')
    if (busy) return alert('Select an open month.')
    const steps = auto
      ? prepare(p).map((t) => ({
          ...t,
          due: t.due < today() && p.target >= today() ? today() : t.due,
        }))
      : reviewMove({ ...p, target: base }, p.target).tasks
    set({ ...p, tasks: steps })
    generate(false)
    dateBase(p.target)
    show(true)
    top()
  }
  if (review)
    return (
      <>
        <Title
          label={'Review   /   Month ' + two(p.slot + 1)}
          hint={'Give on ' + p.target + ' · ' + p.kind}
        >
          {p.title}
        </Title>
        <Private />
        <T>
          These are estimated dates. Check availability and adjust steps as
          needed. No bookings or purchases are made.
        </T>
        {(p.target < today() ||
          p.tasks.some((t) => !t.done && t.due < today())) && (
          <T bold color={C.rust}>
            Some dates have passed. Review timing before continuing.
          </T>
        )}
        <Tasks p={p} set={set} editing />
        <Button
          tone="gold"
          disabled={!allowed('journey.plan', remote?.grants)}
          on={async () => {
            if (
              allowed('journey.plan', remote?.grants) &&
              (await send({ type: 'save', plan: { ...p, review: undefined } }))
            )
              go('Journey')
          }}
        >
          {p.review ? 'Confirm reviewed plan' : 'Save plan'}
        </Button>
        <Button tone="outline" on={() => (show(false), top())}>
          Back to details
        </Button>
      </>
    )
  return (
    <>
      <Title
        label={old ? 'Edit plan' : 'Plan a gesture'}
        hint={v.program.steps[p.slot][1]}
      >
        {old ? 'Refine the details' : 'Make it yours.'}
      </Title>
      <Private />
      <Field
        label="Gesture"
        value={p.title}
        set={(title) => {
          set({ ...p, title })
          if (!old) generate(true)
        }}
        placeholder="A coffee card, a day out…"
      />
      <Row wrap>
        {(['Gift', 'Experience', 'Act of care', 'Words'] as Kind[]).map(
          (kind) => (
            <Chip
              key={kind}
              active={p.kind === kind}
              on={async () => {
                set({ ...p, kind })
                if (!old) generate(true)
              }}
            >
              {kind}
            </Chip>
          ),
        )}
      </Row>
      <Stack gap={9}>
        <Meta>Journey month · {pretty(slotDate(v.start, p.slot), true)}</Meta>
        <Row wrap gap={6}>
          {v.program.steps.map((_, i) => {
            const taken = v.own.plans.some((a) => a.slot === i && a.id !== p.id)
            return !taken ? (
              <Chip
                key={i}
                active={i === p.slot}
                on={() => set({ ...p, slot: i, target: targetFor(i) })}
              >
                {two(i + 1)}
              </Chip>
            ) : null
          })}
        </Row>
        {busy && (
          <T color={C.rust}>This month is taken. Choose another open month.</T>
        )}
      </Stack>
      {occasions(slotDate(v.start, p.slot), v.own.prefs).map((o) => (
        <Button
          key={o.name}
          tone="outline"
          on={() => set({ ...p, target: o.date })}
        >
          {'Use ' + o.name + ' · ' + o.date}
        </Button>
      ))}
      {!!v.own.prefs?.budget && (
        <T>
          {Number(v.own.prefs.budget) === 0
            ? 'No-cost preference · Consider words or practical help.'
            : 'Personal spending guide · ' + v.own.prefs.budget}
        </T>
      )}
      <Field
        label="Give on (YYYY-MM-DD)"
        value={p.target}
        set={(target) => set({ ...p, target })}
      />
      <Card>
        <T bold size={21}>
          {p.kind === 'Experience' ? 'A few logistics' : 'Little details'}
        </T>
        <T color={C.sub}>Optional. Fill in what you know now.</T>
        {p.title.trim() !== '' && (
          <Assistant
            title={p.title}
            slot={p.slot}
            onResult={(r) => add(r.questions)}
          />
        )}
        {fields.map((k) => (
          <Field
            key={k}
            label={k}
            value={p.details[k]}
            set={(x) => {
              set({ ...p, details: { ...p.details, [k]: x } })
              if (!old) generate(true)
            }}
          />
        ))}
      </Card>
      {old && <T>Editing keeps your existing steps. Adjust them in review.</T>}
      <Button tone="gold" icon="next" on={next}>
        Review action plan
      </Button>
    </>
  )
}
function Move({ p }: { p: Plan }) {
  const { send, back } = useApp()
  const [target, set] = useState(p.target)
  const preview = validDate(target) ? reviewMove(p, target) : undefined
  return (
    <>
      <Title
        label="Reschedule"
        hint="Review the changes. Completed steps and your journey month stay in place."
      >
        {p.title}
      </Title>
      <Field label="New date (YYYY-MM-DD)" value={target} set={set} />
      <Row wrap>
        {[1, 7, 14].map((n) => (
          <Chip key={n} on={() => set(shift(p.target, n))}>
            {'+ ' + n + (n === 1 ? ' day' : ' days')}
          </Chip>
        ))}
      </Row>
      {preview?.tasks.map((t, i) => (
        <Card key={t.id}>
          <T bold>{t.text}</T>
          <Meta>
            {t.done ? 'Done · ' + t.due : p.tasks[i].due + ' → ' + t.due}
          </Meta>
          {!t.done && t.due < today() && (
            <T color={C.rust}>This step would be overdue.</T>
          )}
        </Card>
      ))}
      <Button
        tone="gold"
        on={async () => {
          if (await send({ type: 'move', id: p.id, date: target })) back()
        }}
      >
        Confirm new dates
      </Button>
    </>
  )
}
function Reveal({ p }: { p: Plan }) {
  const { v, send, go } = useApp()
  const [summary, set] = useState('')
  return (
    <>
      <Title
        label="Explicit reveal"
        hint="Only this summary and the date given will be shared. Your private notes, checklist and preparation details stay with you."
      >
        Share with {v.partnerName}
      </Title>
      <Field
        label="What should your partner see?"
        value={summary}
        set={set}
        multi
      />
      <Card>
        <Meta>Partner preview / {p.given}</Meta>
        <T bold size={21}>
          {summary || 'Write a short summary above.'}
        </T>
      </Card>
      <Button
        on={async () => {
          if (await send({ type: 'reveal', id: p.id, summary })) go('Us')
        }}
        tone="gold"
      >
        Reveal to partner
      </Button>
    </>
  )
}
export function Planning() {
  const { route, v, go, send, slot } = useApp()
  const [cancel, ask] = useState(false)
  const i = route.slot ?? slot
  const p = v.own.plans.find((x) => x.slot === i)
  if (route.screen === 'Ideas') return <Ideas />
  if (route.screen === 'Plan') return <Editor old={route.id ? p : undefined} />
  if (!p) return <Button on={() => go('Journey')}>Return to journey</Button>
  if (route.screen === 'Move') return <Move p={p} />
  if (route.screen === 'Reveal') return <Reveal p={p} />
  const save = (plan: Plan) => send({ type: 'save', plan })
  return (
    <>
      <Title
        label={'Month ' + two(i + 1) + ' / ' + status(p)}
        hint={
          p.kind + ' · ' + (p.given ? 'Given ' + p.given : 'Target ' + p.target)
        }
      >
        {p.title}
      </Title>
      <Private />
      {p.review ? (
        <Card>
          <T>
            Location changed on {p.review}. Check travel, venue, childcare,
            contacts and unfinished steps before continuing.
          </T>
          <Button on={() => go('Plan', { slot: i, id: p.id })}>
            Review logistics
          </Button>
        </Card>
      ) : p.given ? (
        <Card>
          <T bold size={21}>
            {p.summary ? 'Shared summary' : 'Given, still private'}
          </T>
          {p.summary ? (
            <>
              <T>{p.summary}</T>
              <Link on={() => go('History')}>View shared history</Link>
            </>
          ) : v.partner ? (
            <Button tone="gold" on={() => go('Reveal', { slot: i })}>
              Preview reveal
            </Button>
          ) : (
            <Link on={() => go('Connect')}>Connect to share</Link>
          )}
        </Card>
      ) : (
        <>
          {!p.paused && (
            <>
              <Tasks p={p} set={save} editing={false} />
              <Button
                tone={p.ready ? 'outline' : 'gold'}
                on={() => save({ ...p, ready: !p.ready })}
              >
                {p.ready ? 'Return to preparation' : 'Mark ready'}
              </Button>
              {p.ready && (
                <>
                  <T>
                    Marking given records today’s date. You choose separately
                    when to reveal it.
                  </T>
                  <Button
                    on={() => send({ type: 'give', id: p.id, date: today() })}
                  >
                    Mark given
                  </Button>
                </>
              )}
            </>
          )}
          <Row wrap>
            <Link on={() => go('Plan', { slot: i, id: p.id })}>Edit plan</Link>
            <Link on={() => go('Move', { slot: i })}>Reschedule</Link>
            <Link on={() => save({ ...p, paused: !p.paused })}>
              {p.paused ? 'Resume' : 'Pause'}
            </Link>
          </Row>
        </>
      )}
      {Object.values(p.details).some(Boolean) && (
        <Card>
          <Meta>Private details</Meta>
          {Object.entries(p.details)
            .filter(([, x]) => x)
            .map(([k, x]) => (
              <T key={k}>
                {k} · {x}
              </T>
            ))}
        </Card>
      )}
      {!p.given &&
        (!cancel ? (
          <Link on={() => ask(true)}>Cancel gesture</Link>
        ) : (
          <Card>
            <T>Remove this plan and its steps? The month will reopen.</T>
            <Button
              tone="danger"
              on={async () => {
                if (await send({ type: 'cancel', id: p.id })) go('Journey')
              }}
            >
              Remove plan
            </Button>
            <Link on={() => ask(false)}>Keep it</Link>
          </Card>
        ))}
    </>
  )
}
