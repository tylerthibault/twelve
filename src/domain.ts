import type { Preferences } from './preferences.ts'
export const program = {
  id: 'year-of-knowing',
  version: 1,
  name: 'A year of knowing you',
  steps: [
    [
      'Start with a small detail',
      'What do they reach for on an ordinary morning?',
    ],
    [
      'Make the day lighter',
      'Which small responsibility could you take off their plate?',
    ],
    [
      'Make room for what they love',
      'What have they been wishing they had more time for?',
    ],
    ['Say it out loud', 'What have you admired lately but left unsaid?'],
    ['Revisit a first', 'Which early memory still makes the two of you smile?'],
    [
      'Find a new favorite',
      'What is something you could try for the first time together?',
    ],
    ['Give a little quiet', 'When do they feel most at ease?'],
    ['Gather their people', 'Who have they been missing lately?'],
    ['Create a ritual', 'What would you both look forward to each week?'],
    [
      'Celebrate their progress',
      'What small win deserves a moment of its own?',
    ],
    [
      'Make something by hand',
      'What could you create that only the two of you would understand?',
    ],
    [
      'Remember the year',
      'Which moments would you love to carry into next year?',
    ],
  ],
} as const
export type Program = {
  id: string
  name: string
  version: number
  purpose?: string
  steps: ReadonlyArray<readonly [string, string]>
}
export type User = string
export const other = (x: User): User => (x === 'Alex' ? 'Sam' : 'Alex')
export type Kind = 'Gift' | 'Experience' | 'Act of care' | 'Words'
export type Task = {
  id: string
  text: string
  due: string
  done: boolean
  after?: string
}
export type Plan = {
  id: string
  slot: number
  title: string
  kind: Kind
  target: string
  details: Record<string, string>
  tasks: Task[]
  ready: boolean
  paused: boolean
  given?: string
  summary?: string
  review?: string
}
export type Note = {
  id: string
  body: string
  date: string
  idea: boolean
  active: boolean
  local?: boolean
  corrected?: string
  retired?: string
}
export const profileFields = [
  'Interests',
  'Little favorites',
  'Feeling cared for',
  'Things to avoid',
  'Everyday rhythms',
  'Ways to feel loved',
  'Something to try',
] as const
export type Profile = Partial<Record<(typeof profileFields)[number], string>>
export type Feedback = {
  rating: number
  note: string
  share: boolean
  learn: boolean
}
export type Person = {
  profile: Profile
  share: (keyof Profile)[]
  notes: Note[]
  plans: Plan[]
  skipped: number[]
  responses: Record<string, Feedback>
  prefs?: Preferences
  draft?: Profile
  complete: boolean
}
export type State = {
  version: 1
  people: Record<User, Person>
  start: string
  connection: 'separate' | 'pending' | 'linked' | 'declined' | 'disconnected'
  inviter?: User
}
export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 9)
export const two = (n: number) => String(n).padStart(2, '0')
export const today = () => {
  const d = new Date()
  return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-')
}
const date = (d: string) => new Date(d + 'T12:00:00Z')
const iso = (d: Date) => d.toISOString().slice(0, 10)
export const validDate = (d: string) =>
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(+date(d)) &&
  iso(date(d)) === d &&
  d >= '1900-01-01' &&
  d < '9998-01-01'
export const shift = (d: string, n: number) =>
  iso(new Date(+date(d) + n * 86400000))
export function slotDate(start: string, n: number) {
  const d = date(start)
  d.setUTCDate(1)
  d.setUTCMonth(d.getUTCMonth() + n)
  return iso(d)
}
export function current(start: string, now: string) {
  const a = date(start),
    b = date(now)
  return Math.min(
    11,
    Math.max(
      0,
      (b.getUTCFullYear() - a.getUTCFullYear()) * 12 +
        b.getUTCMonth() -
        a.getUTCMonth(),
    ),
  )
}
export function pretty(d: string, month = false) {
  if (!validDate(d)) return d
  return date(d).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    ...(month ? { year: 'numeric' } : { day: 'numeric' }),
  })
}
export function startPlan(
  slot: number,
  title: string,
  kind: Kind,
  target: string,
): Plan {
  return {
    id: uid(),
    slot,
    title,
    kind,
    target,
    details: {},
    tasks: [],
    ready: false,
    paused: false,
  }
}
export function questions(p: Plan) {
  switch (p.kind) {
    case 'Gift':
      return /card|coffee/i.test(p.title)
        ? ['Shop', 'Amount', 'Delivery method']
        : ['Where to find or make it', 'Budget', 'Delivery method']
    case 'Experience':
      return [
        'Where',
        'Who to include',
        'Food or supplies',
        'Care or transport',
        'Budget',
        ...(/night out|friends|party|dinner|concert|restaurant|tickets/i.test(
          p.title,
        )
          ? ['Reservation', 'Booking deadline (YYYY-MM-DD)']
          : []),
      ]
    case 'Act of care':
      return ['What would help', 'Supplies']
    case 'Words':
      return ['A moment to mention', 'How to share it']
  }
}
export function prepare(p: Plan): Task[] {
  const result: Task[] = []
  const add = (text: string, lead: number, requires?: number) => {
    result.push({
      id: uid(),
      text,
      due: shift(p.target, -lead),
      done: false,
      after: requires === undefined ? undefined : result[requires].id,
    })
  }
  const d = p.details
  switch (p.kind) {
    case 'Experience':
      add('Check the date and location' + (d.Where ? ' · ' + d.Where : ''), 21)
      add(
        'Confirm availability' +
          (d['Who to include'] ? ' · ' + d['Who to include'] : ''),
        14,
        0,
      )
      if (d.Reservation) {
        add('Reserve ' + d.Reservation, 12, 1)
        const deadline = d['Booking deadline (YYYY-MM-DD)']
        if (deadline && validDate(deadline) && deadline <= p.target) {
          result[2].due = deadline
          if (result[1].due > deadline) result[1].due = deadline
          if (result[0].due > deadline) result[0].due = deadline
        }
      }
      if (d['Care or transport'])
        add('Arrange ' + d['Care or transport'], 10, 0)
      if (d['Food or supplies']) add('Pick up ' + d['Food or supplies'], 1, 1)
      add('Prepare the space or confirm the route', 0, 1)
      break
    case 'Gift':
      add(
        'Get ' +
          p.title +
          (d.Shop ? ' at ' + d.Shop : '') +
          (d.Amount ? ' · ' + d.Amount : ''),
        /card|coffee|flowers|chocolate/i.test(p.title) ? 1 : 7,
      )
      add(d['Delivery method'] || 'Wrap it or add a personal note', 0, 0)
      break
    case 'Words':
      add(
        'Draft a few lines' +
          (d['A moment to mention']
            ? ' about ' + d['A moment to mention']
            : ''),
        2,
      )
      add(d['How to share it'] || 'Find a quiet moment to share', 0, 0)
      break
    case 'Act of care':
      if (d.Supplies) add('Gather ' + d.Supplies, 2)
      add(d['What would help'] || p.title, 0)
      break
  }
  return result
}
export function seed(now: string, sample: boolean): State {
  const blank = (): Person => ({
    profile: {},
    share: [],
    complete: sample,
    plans: [],
    skipped: [],
    notes: [],
    responses: {},
  })
  const Alex = blank(),
    Sam = blank()
  const start = slotDate(now, sample ? -2 : 0)
  if (sample) {
    Alex.profile = {
      Interests: 'Film photography and trail walks',
      'Feeling cared for': 'Time together without phones',
    }
    Sam.profile = {
      Interests: 'Pottery and independent bookstores',
      'Little favorites': 'Oat lattes at Juniper',
      'Feeling cared for': 'Protected time to make things',
    }
    Alex.share = ['Interests', 'Feeling cared for']
    Sam.share = ['Interests', 'Little favorites', 'Feeling cared for']
    Alex.notes = [
      {
        id: uid(),
        body: 'Sam lit up talking about the new pottery studio down the street.',
        date: shift(now, -2),
        active: true,
        idea: false,
      },
      {
        id: uid(),
        body: 'A slow Sunday at the used book market',
        date: shift(now, -6),
        active: true,
        idea: true,
      },
    ]
    const p = startPlan(2, 'A pottery afternoon', 'Experience', shift(now, 9))
    p.details = {
      Where: 'Clay House',
      'Who to include': 'Just us',
      'Food or supplies': 'Two aprons',
    }
    p.tasks = prepare(p)
    p.tasks[0].done = true
    p.tasks[1].due = shift(now, 1)
    Alex.plans = [p]
    for (const [slot, title] of [
      'Coffee before sunrise',
      'A chore-free weekend',
    ].entries()) {
      const day = shift(slotDate(start, slot), 8)
      Alex.plans.push({
        ...startPlan(slot, title, slot ? 'Act of care' : 'Gift', day),
        ready: true,
        given: day,
        summary: title,
      })
      Sam.responses[Alex.plans[Alex.plans.length - 1].id] = {
        rating: 5,
        note: slot
          ? 'A real chance to rest.'
          : 'The early walk was my favorite part.',
        share: true,
        learn: false,
      }
    }
  }
  return {
    version: 1,
    connection: sample ? 'linked' : 'separate',
    start,
    people: { Alex, Sam },
  }
}
export const status = (p: Plan) =>
  p.review
    ? 'Review logistics'
    : p.given
      ? p.summary
        ? 'Revealed'
        : 'Given'
      : p.paused
        ? 'Paused'
        : p.ready
          ? 'Ready'
          : p.tasks.some((t) => t.done)
            ? 'Preparing'
            : 'Planned'
export function view(s: State, user: User, peer = other(user)) {
  const own = s.people[user],
    theirs = s.people[peer],
    linked = s.connection === 'linked'
  const partner = linked
    ? (Object.fromEntries(
        theirs.share.map((k) => [k, theirs.profile[k]]),
      ) as Profile)
    : undefined
  const memories = (person: Person, recipient: Person, mine: boolean) =>
    linked
      ? person.plans
          .filter((p) => p.summary && p.given)
          .map((p) => {
            const f = recipient.responses[p.id]
            return {
              id: p.id,
              summary: p.summary!,
              date: p.given!,
              feedback: mine || f?.share ? f : undefined,
            }
          })
      : []
  return {
    program: program as Program,
    space: undefined as string | undefined,
    user,
    name: user,
    partnerName: peer,
    own,
    partner,
    connection: s.connection,
    inviter: s.inviter,
    start: s.start,
    received: memories(theirs, own, true),
    sent: memories(own, theirs, false),
  }
}
export type Scope = ReturnType<typeof view>
export function suggest(v: Scope, slot: number) {
  const ideas: { title: string; kind: Kind; why: string }[] = []
  const active = v.own.notes.filter((n) => n.active && !n.idea)
  const friends = active.find((n) => /miss.*friend|friend.*miss/i.test(n.body))
  const recent = v.own.plans
    .filter((p) => p.given)
    .sort((a, b) => b.given!.localeCompare(a.given!))[0]
  if (
    friends &&
    !/call/i.test(recent?.title ?? '') &&
    !/call/i.test(v.partner?.['Things to avoid'] ?? '')
  ) {
    ideas.push({
      title: 'Take care of an evening chore so they can call a friend',
      kind: 'Act of care',
      why:
        'Your observation · ' +
        friends.body +
        ' · No cost' +
        (recent ? ' · A change from ' + recent.title : ''),
    })
  }
  const care =
    v.partner?.['Ways to feel loved'] || v.partner?.['Feeling cared for']
  if (care)
    ideas.push({
      title: 'Write down a time they helped you feel understood',
      kind: 'Words',
      why: 'Shared example of care · ' + care,
    })
  const wish = v.partner?.['Something to try']
  if (wish)
    ideas.push({
      title: 'Make space to try ' + wish,
      kind: 'Experience',
      why: 'Shared wish · ' + wish,
    })
  const reaction = [...v.sent]
    .sort((a, b) => b.date.localeCompare(a.date))
    .find((r) => r.feedback?.learn && r.feedback.note)
  const f = reaction?.feedback
  if (f)
    ideas.push({
      title:
        f.rating && f.rating <= 2
          ? 'Try a different approach and ask what would feel better'
          : 'Build on what felt special with a new shared ritual',
      kind: 'Experience',
      why: 'Partner feedback · ' + reaction!.date + ' · ' + f.note,
    })
  const interest = v.partner?.Interests
  if (interest)
    ideas.push({
      title: 'Set aside an afternoon for ' + interest.split(/,| and /i)[0],
      kind: 'Experience',
      why: 'Shared interests · ' + interest,
    })
  const note = v.own.notes.find((n) => !n.idea && n.active)
  if (note)
    ideas.push({
      title: 'Make time for something they mentioned',
      kind: 'Act of care',
      why:
        'Your observation · ' +
        (note.corrected ?? note.date) +
        ' · ' +
        note.body,
    })
  const favorite = v.partner?.['Little favorites']
  if (favorite)
    ideas.push({
      title: 'A small treat inspired by ' + favorite,
      kind: 'Gift',
      why: 'From their shared favorites',
    })
  ideas.push(
    {
      title: 'Write a note about a small thing you noticed',
      kind: 'Words',
      why: v.program.steps[slot][1],
    },
    {
      title: 'Take over a task for an evening',
      kind: 'Act of care',
      why: 'A little breathing room, at no cost.',
    },
    {
      title: 'Coffee gift card',
      kind: 'Gift',
      why: 'Choose a spot they return to.',
    },
  )
  const avoid =
    v.partner?.['Things to avoid']
      ?.toLowerCase()
      .split(/[^a-z]+/)
      .filter((w) => w.length >= 4) ?? []
  return ideas
    .filter(
      (x) =>
        !(
          v.own.prefs?.budget &&
          Number(v.own.prefs.budget) === 0 &&
          x.kind === 'Gift'
        ),
    )
    .filter(
      (a) =>
        a.title !== recent?.title &&
        !avoid.some((w) => a.title.toLowerCase().includes(w)),
    )
}

export type Command =
  | { type: 'invite' | 'accept' | 'disconnect' | 'decline' }
  | { type: 'profile'; profile: Profile; share: (keyof Profile)[] }
  | { type: 'preferences'; prefs: Preferences }
  | { type: 'relocate'; date: string }
  | { type: 'start'; date: string }
  | { type: 'note'; note: Note }
  | { type: 'forget'; id: string }
  | { type: 'save'; plan: Plan }
  | { type: 'skip'; slot: number }
  | { type: 'move' | 'give'; id: string; date: string }
  | { type: 'reveal'; id: string; summary: string }
  | { type: 'cancel'; id: string }
  | { type: 'respond'; id: string; feedback?: Feedback }

function check(ok: unknown, msg = 'This action is unavailable.'): asserts ok {
  if (!ok) throw Error(msg)
}
export function reviewMove(p: Plan, target: string) {
  check(validDate(target), 'Use a valid date in YYYY-MM-DD format.')
  const delta = (+date(target) - +date(p.target)) / 86400000
  return {
    ...p,
    target,
    tasks: p.tasks.map((t) =>
      t.done ? t : { ...t, due: shift(t.due, delta) },
    ),
  }
}
export function validateTasks(p: Plan) {
  check(validDate(p.target), 'Use a valid date in YYYY-MM-DD format.')
  const ids = new Set<string>()
  for (const t of p.tasks) {
    check(
      t.text.trim() && validDate(t.due),
      'Each action needs a title and valid date.',
    )
    const parent = p.tasks.find((a) => a.id === t.after)
    if (t.after)
      check(
        parent &&
          ids.has(parent.id) &&
          (!t.done || parent.done) &&
          (t.done || parent.done || parent.due <= t.due),
        'Check the order and dates of dependent actions.',
      )
    check(
      t.done || t.due <= p.target,
      'Schedule open actions by the delivery date.',
    )
    ids.add(t.id)
  }
}
export function act(
  prev: State,
  user: User,
  c: Command,
  peer = other(user),
): State {
  const s: State = JSON.parse(JSON.stringify(prev))
  const me = s.people[user],
    otherPerson = s.people[peer]
  switch (c.type) {
    case 'invite':
      check(s.connection !== 'linked' && s.connection !== 'pending')
      s.inviter = user
      s.connection = 'pending'
      break
    case 'accept':
    case 'decline':
      check(s.connection === 'pending' && s.inviter !== user)
      s.connection = c.type === 'accept' ? 'linked' : 'declined'
      break
    case 'disconnect':
      s.connection = 'disconnected'
      s.inviter = undefined
      break
    case 'start':
      check(
        validDate(c.date) && !me.plans.length && !otherPerson.plans.length,
        'Choose a start month before adding gestures.',
      )
      s.start = slotDate(c.date, 0)
      break
    case 'profile':
      delete me.draft
      me.profile = c.profile
      me.share = c.share.filter((k) => c.profile[k]?.trim())
      me.complete = true
      break
    case 'preferences':
      for (const d of [c.prefs.birthday, c.prefs.anniversary])
        check(!d || validDate('2000-' + d), 'Use a real date in MM-DD format.')
      check(
        !c.prefs.budget ||
          /^(0|[1-9][0-9]{0,6})([.][0-9]{1,2})?$/.test(c.prefs.budget),
        'Use a positive amount or 0 for no cost.',
      )
      me.prefs = c.prefs
      break
    case 'relocate':
      check(validDate(c.date))
      for (const n of me.notes)
        if (n.local && n.active) {
          n.active = false
          n.retired = c.date
        }
      for (const p of me.plans)
        if (
          !p.given &&
          (p.kind === 'Experience' ||
            p.details.Shop ||
            p.details['Where to find or make it'])
        ) {
          p.review = c.date
          p.ready = false
        }
      break
    case 'note': {
      const prior = me.notes.find((n) => n.id === c.note.id)
      check(c.note.body.trim(), 'Write a few words first.')
      const next = {
        ...c.note,
        date: prior?.date ?? c.note.date,
        corrected:
          prior && prior.body !== c.note.body ? today() : prior?.corrected,
        retired: c.note.active ? undefined : (prior?.retired ?? today()),
      }
      me.notes = [next, ...me.notes.filter((n) => n.id !== c.note.id)]
      break
    }
    case 'forget':
      me.notes = me.notes.filter((n) => n.id !== c.id)
      break
    case 'save': {
      const p = c.plan
      check(
        !p.given && !p.summary && p.title.trim() && program.steps[p.slot],
        'Choose a gesture and month.',
      )
      check(
        !me.plans.some((a) => (a.id === p.id ? a.given : a.slot === p.slot)),
        'This month already has a gesture. Choose a different month.',
      )
      check(!otherPerson.plans.some((a) => a.id === p.id))
      validateTasks(p)
      me.skipped = me.skipped.filter((x) => x !== p.slot)
      me.plans = [p, ...me.plans.filter((a) => a.id !== p.id)]
      break
    }
    case 'skip':
      check(!me.plans.some((p) => p.slot === c.slot))
      me.skipped = me.skipped.includes(c.slot)
        ? me.skipped.filter((i) => i !== c.slot)
        : [...me.skipped, c.slot]
      break
    case 'respond': {
      check(
        s.connection === 'linked' &&
          otherPerson.plans.some((p) => p.id === c.id && p.given && p.summary),
      )
      if (!c.feedback) delete me.responses[c.id]
      else {
        check(
          c.feedback.rating >= 0 &&
            c.feedback.rating <= 5 &&
            (c.feedback.rating || c.feedback.note.trim()),
          'Choose a rating or add a reflection.',
        )
        me.responses[c.id] = {
          ...c.feedback,
          learn: c.feedback.share && c.feedback.learn,
        }
      }
      break
    }
    default: {
      const p = me.plans.find((p) => p.id === c.id)
      check(p)
      if (c.type === 'reveal') {
        check(
          p.given &&
            !p.summary &&
            s.connection === 'linked' &&
            c.summary.trim(),
          'Connect and enter a summary to reveal.',
        )
        p.summary = c.summary.trim()
        break
      }
      check(!p.given)
      if (c.type === 'give') check(!p.review, 'Review logistics first.')
      if (c.type === 'move') {
        Object.assign(p, reviewMove(p, c.date))
        validateTasks(p)
      }
      if (c.type === 'give') {
        check(validDate(c.date))
        p.given = c.date
        p.paused = false
      }
      if (c.type === 'cancel') me.plans = me.plans.filter((a) => a.id !== c.id)
    }
  }
  return s
}

export function providerContext(
  v: Scope,
  a: { task: string; slot: number; title?: string },
) {
  return {
    task: a.task,
    theme: v.program.steps[a.slot],
    idea: a.title,
    // Do not export the other person's profile or feedback without separate provider consent.
    observations: v.own.notes
      .filter((n) => n.active && !n.idea)
      .slice(0, 2)
      .map((n) => ({ date: n.date, text: n.body.slice(0, 200) })),
    history: v.own.plans
      .filter((p) => p.given)
      .sort((a, b) => b.given!.localeCompare(a.given!))
      .slice(0, 2)
      .map((p) => ({ date: p.given, kind: p.kind })),
  }
}
