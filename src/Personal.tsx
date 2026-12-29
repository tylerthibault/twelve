import { VoiceAnswer } from './VoiceAnswer'
import { allowed } from './features'
import { Connection, AccountControls } from './Online'
import React, { useState, useRef, useEffect } from 'react'
import { View } from 'react-native'
import {
  other,
  profileFields,
  slotDate,
  pretty,
  today,
  uid,
  validDate,
  type Profile,
  type Note,
  type Feedback,
} from './domain'
import {
  Button,
  C,
  Card,
  Check,
  Chip,
  Columns,
  Field,
  Item,
  Link,
  Meta,
  Private,
  Row,
  Section,
  Stack,
  T,
  Title,
  useApp,
} from './ui'

const prompts = [
  'What would you happily spend a free afternoon doing?',
  'What tiny treat makes a long day a little better?',
  'When did you last feel really cared for? What did your partner do?',
  'Is there anything you would prefer your partner to avoid planning?',
  'When in an ordinary week do you most welcome a little time together?',
  'What kind of care feels welcome now, from practical help to words or affection?',
  'What is something new you would enjoy trying together?',
]
function ProfileEditor() {
  const { v, route, go, send, remote } = useApp()
  const saved = useRef(v.own.draft)
  const [form, set] = useState(v.own.draft ?? v.own.profile)
  const [status, notify] = useState('')
  const pending = useRef(Promise.resolve())
  const active = !!remote && !!route.setup && !v.own.complete
  function persist(value: Profile) {
    const task = pending.current.then(async () => {
      if (!remote || saved.current === value) return
      await remote.saveDraft(value, saved.current)
      saved.current = value
    })
    pending.current = task.catch(() => {})
    return task
  }
  useEffect(() => {
    if (!active || form === v.own.profile || form === saved.current) return
    let current = true
    notify('Saving draft…')
    const timer = setTimeout(() => {
      persist(form).then(
        () => {
          if (current) notify('Draft saved')
        },
        () => {
          if (current)
            notify(
              'Draft not saved. Review your connection or changes on another device.',
            )
        },
      )
    }, 300)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [form, active])
  const [share, allow] = useState(v.own.share)
  const [mode, choose] = useState<'choose' | 'guided' | 'typed' | 'review'>(
    route.setup && !v.own.draft ? 'choose' : 'typed',
  )
  const [step, move] = useState(0)
  const answer = form[profileFields[step]]?.trim()
  const follow =
    answer && answer.length < 35
      ? [
          'What do you enjoy most about that activity?',
          'Is there a particular time or place that makes it special?',
          'What part of that moment mattered most?',
        ][step]
      : undefined
  async function save() {
    if (active && Object.keys(form).length)
      try {
        await persist(form)
      } catch {
        notify(
          'Draft not saved. Check your connection or reopen to compare changes.',
        )
        return
      }
    if (await send({ type: 'profile', profile: form, share })) {
      if (route.setup && !v.partner) go('Start')
      else go('Us')
    }
  }
  function field(k: keyof Profile, i: number) {
    return (
      <Field
        key={k}
        label={prompts[i]}
        value={form[k]}
        placeholder="Skip or add a few words"
        set={(x) => set({ ...form, [k]: x })}
        multi={mode === 'guided'}
      />
    )
  }
  return (
    <>
      <Title
        label={'My profile   /   ' + v.name}
        hint="Choose which answers your partner can see. Skip anything you like."
      >
        {mode === 'review' ? 'Review and share' : 'What feels like you?'}
      </Title>
      {!!status && <T>{status}</T>}
      {mode === 'choose' && (
        <>
          <Card>
            <T size={21} bold>
              One question at a time
            </T>
            <T>
              Speak or type at your own pace. Dictation depends on your device.
              You can skip any question.
            </T>
            <Button on={() => choose('guided')}>Guided conversation</Button>
          </Card>
          <Button tone="outline" on={() => choose('typed')}>
            Typed questionnaire
          </Button>
        </>
      )}
      {mode === 'typed' && (
        <>
          <Card>{profileFields.slice(0, 4).map(field)}</Card>
          <Section>Optional details</Section>
          <Card>{profileFields.slice(4).map((k, i) => field(k, i + 4))}</Card>
          <Button on={() => choose('review')} tone="gold">
            Review sharing
          </Button>
          <Link on={() => choose('guided')}>One question at a time</Link>
        </>
      )}
      {mode === 'guided' && (
        <>
          <Card>
            <Meta>
              Guided interview / {step + 1} of {profileFields.length}
            </Meta>
            {field(profileFields[step], step)}
            {follow && <T>{follow}</T>}
            {allowed('profile.dictation', remote?.grants) && (
              <VoiceAnswer
                key={step}
                prompt={follow ?? prompts[step]}
                onAnswer={(text) =>
                  set((previous) => ({
                    ...previous,
                    [profileFields[step]]: [previous[profileFields[step]], text]
                      .filter(Boolean)
                      .join(' '),
                  }))
                }
              />
            )}
            <Button
              on={() =>
                step === profileFields.length - 1
                  ? choose('review')
                  : move(step + 1)
              }
              tone="gold"
            >
              {step === profileFields.length - 1
                ? 'Review sharing'
                : form[profileFields[step]]
                  ? 'Continue'
                  : 'Skip'}
            </Button>
            {step > 0 && (
              <Link on={() => move(step - 1)}>Previous question</Link>
            )}
          </Card>
          <Link on={() => choose('typed')}>See all questions</Link>
        </>
      )}
      {mode === 'review' && (
        <>
          <Card>
            <Section>Share with {v.partnerName}</Section>
            <T>
              Only checked answers will be shared once you connect. Uncheck to
              revoke access.
            </T>
            {profileFields.map((k) =>
              form[k]?.trim() ? (
                <Check
                  key={k}
                  value={share.includes(k)}
                  on={() =>
                    allow(
                      share.includes(k)
                        ? share.filter((x) => x !== k)
                        : [...share, k],
                    )
                  }
                >
                  <Meta>{k}</Meta>
                  <T>{form[k]}</T>
                </Check>
              ) : null,
            )}
            {!Object.values(form).some((x) => x?.trim()) && (
              <T>Nothing to share yet. Add details any time.</T>
            )}
          </Card>
          <Button on={save} tone="gold">
            Save profile
          </Button>
          <Link on={() => choose('typed')}>Edit answers</Link>
        </>
      )}
    </>
  )
}
function Journal() {
  const { v, go, route } = useApp()
  const [ideas, set] = useState(!!route.idea)
  const [q, search] = useState('')
  const notes = v.own.notes.filter(
    (n) =>
      n.idea === ideas && n.body.toLowerCase().includes(q.trim().toLowerCase()),
  )
  return (
    <>
      <Title label="Journal">Notice what matters.</Title>
      <Private />
      <Row wrap>
        <Chip active={!ideas} on={() => set(false)}>
          Observations
        </Chip>
        <Chip active={ideas} on={() => set(true)}>
          Saved ideas
        </Chip>
      </Row>
      <Button tone="gold" icon="plus" on={() => go('Capture', { idea: ideas })}>
        {ideas ? 'Add idea' : 'Log observation'}
      </Button>
      <Field
        label="Search journal"
        value={q}
        set={search}
        placeholder="Find a detail…"
      />
      {notes.length === 0 && (
        <Card>
          <T>
            {q
              ? 'No matching entries.'
              : ideas
                ? 'Save a possibility without choosing a date.'
                : 'What did they mention in passing today?'}
          </T>
        </Card>
      )}
      {notes.map((n) => (
        <Card key={n.id}>
          <Meta>
            {pretty(n.date)} ·{' '}
            {ideas ? 'Idea' : n.active ? 'Observation' : 'Past observation'}
          </Meta>
          <T size={20} bold>
            {n.body}
          </T>
          <Row wrap>
            <Link on={() => go('Capture', { note: n })}>Edit</Link>
            <Link on={() => go('Plan', { title: n.body })}>Make a plan</Link>
            {!ideas && (
              <Link on={() => go('Capture', { idea: true, title: n.body })}>
                Save as idea
              </Link>
            )}
          </Row>
        </Card>
      ))}
    </>
  )
}
function Capture() {
  const { remote, route, go, send, back } = useApp()
  const [n, set] = useState<Note>(
    () =>
      route.note ?? {
        id: uid(),
        date: today(),
        idea: !!route.idea,
        body: route.title ?? '',
        active: true,
      },
  )
  const [confirm, ask] = useState(false)
  return (
    <>
      <Title label={n.idea ? 'Saved idea' : 'Private observation'}>
        {n.idea ? 'Keep an idea' : 'What did you notice?'}
      </Title>
      <Private />
      <Field
        label={n.idea ? 'Idea' : 'Observation'}
        value={n.body}
        multi
        placeholder="A small detail worth remembering…"
        set={(body) => set({ ...n, body })}
      />
      {!n.idea && (
        <Check value={n.active} on={() => set({ ...n, active: !n.active })}>
          Use this observation for my idea prompts
        </Check>
      )}
      {!n.idea && (
        <Check value={!!n.local} on={() => set({ ...n, local: !n.local })}>
          Depends on where we live
        </Check>
      )}
      <Button
        tone="gold"
        disabled={!allowed('journal.capture', remote?.grants)}
        on={async () => {
          if (await send({ type: 'note', note: n }))
            go('Journal', { idea: n.idea })
        }}
      >
        {n.idea ? 'Save idea' : 'Save observation'}
      </Button>
      {route.note && (
        <Button
          tone="danger"
          on={async () => {
            if (!confirm) ask(true)
            else if (await send({ type: 'forget', id: n.id }))
              go('Journal', { idea: n.idea })
          }}
        >
          {confirm ? 'Confirm deletion' : 'Delete entry'}
        </Button>
      )}
      <Link on={back}>Cancel</Link>
    </>
  )
}
function Reflection() {
  const { route, v, go, send } = useApp()
  const r = v.received.find((a) => a.id === route.id)
  const [f, set] = useState<Feedback>(
    r?.feedback ?? { rating: 0, note: '', share: false, learn: false },
  )
  if (!r) return <T>There’s no shared gesture to reflect on.</T>
  async function save(feedback?: Feedback) {
    if (await send({ type: 'respond', id: r!.id, feedback })) go('Us')
  }
  return (
    <>
      <Title
        label={'Received   /   ' + pretty(r.date)}
        hint="Optional and yours to edit. There’s no right answer."
      >
        {r.summary}
      </Title>
      <Card>
        <T bold>How meaningful did this feel?</T>
        <Row wrap>
          {[1, 2, 3, 4, 5].map((i) => (
            <Chip
              key={i}
              active={f.rating === i}
              on={() => set({ ...f, rating: f.rating === i ? 0 : i })}
            >
              {String(i)}
            </Chip>
          ))}
        </Row>
        <Meta>1 · A little / 5 · Very much</Meta>
        <Field
          multi
          label="What felt caring? What would you change?"
          value={f.note}
          set={(note) => set({ ...f, note })}
        />
        <Check
          value={f.share}
          on={() => set({ ...f, share: !f.share, learn: false })}
        >
          Share my feedback with {v.partnerName}
        </Check>
        {f.share && (
          <Check value={f.learn} on={() => set({ ...f, learn: !f.learn })}>
            Let my remarks inform future idea prompts
          </Check>
        )}
      </Card>
      <Button tone="gold" on={() => save(f)}>
        Save reflection
      </Button>
      {r.feedback && (
        <Button tone="outline" on={() => save()}>
          Withdraw feedback
        </Button>
      )}
      <Link on={() => go('Today')}>Skip for now</Link>
    </>
  )
}
function History() {
  const { v, go } = useApp()
  return (
    <>
      <Title label="Us   /   History">Shared memories</Title>
      {(['received', 'sent'] as const).map((k) => (
        <Stack key={k}>
          <Section>
            {k === 'received' ? 'Received' : 'Given and revealed'}
          </Section>
          {!v[k].length && <T color={C.sub}>No shared moments here yet.</T>}
          {[...v[k]]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((r) => (
              <Card key={r.id}>
                <Meta>{r.date}</Meta>
                <T bold size={22}>
                  {r.summary}
                </T>
                {r.feedback && (
                  <>
                    <Meta>
                      {r.feedback.share
                        ? 'Shared reflection'
                        : 'My private reflection'}
                    </Meta>
                    <T>
                      {r.feedback.rating ? r.feedback.rating + ' / 5   ' : ''}
                      {r.feedback.note}
                    </T>
                  </>
                )}
                {k === 'received' && (
                  <Button on={() => go('Feedback', { id: r.id })}>
                    {r.feedback ? 'Edit reflection' : 'Leave feedback'}
                  </Button>
                )}
              </Card>
            ))}
        </Stack>
      ))}
    </>
  )
}
function PreferencesCard() {
  const { v, send, alert } = useApp()
  const [prefs, set] = useState(v.own.prefs ?? {})
  return (
    <Card>
      <Section>Private planning preferences</Section>
      <T>
        All optional. Use month and day only. A leap birthday uses February 28
        in shorter years. Enter 0 to prefer free ideas.
      </T>
      <Field
        label="Partner birthday (MM-DD)"
        value={prefs.birthday}
        set={(birthday) => set({ ...prefs, birthday })}
      />
      <Field
        label="Anniversary (MM-DD)"
        value={prefs.anniversary}
        set={(anniversary) => set({ ...prefs, anniversary })}
      />
      <Field
        label="Spending guide per gesture"
        value={prefs.budget}
        set={(budget) => set({ ...prefs, budget })}
      />
      <Button
        on={async () => {
          if (await send({ type: 'preferences', prefs }))
            alert('Preferences saved.')
        }}
      >
        Save preferences
      </Button>
    </Card>
  )
}
export function Personal() {
  const { remote, route, v, go, send, switchUser, reset, alert } = useApp()
  const [confirm, ask] = useState(false)
  const [month, setMonth] = useState(v.start.slice(0, 7))
  const name = v.partnerName,
    linked = !!v.partner
  const swap = (
    <Button icon="switch" on={() => switchUser(name)}>
      {'Switch to ' + name}
    </Button>
  )
  const connection = (
    <>
      <Meta>Connection · {v.connection}</Meta>
      {linked ? (
        <Button
          tone="outline"
          on={async () => {
            if (!confirm) ask(true)
            else if (await send({ type: 'disconnect' })) go('Us')
          }}
        >
          {confirm ? 'Confirm disconnect' : 'Disconnect partners'}
        </Button>
      ) : v.connection === 'pending' ? (
        v.inviter === v.user ? (
          <>
            <T>Invitation waiting. Switch accounts to respond as {name}.</T>
            <Link on={() => send({ type: 'disconnect' })}>
              Revoke invitation
            </Link>
          </>
        ) : (
          <>
            <T>
              {name} would like to start a journey with you. Only selected
              answers and explicit reveals will be shared.
            </T>
            <Button
              tone="gold"
              on={async () => {
                if (await send({ type: 'accept' })) go('Us')
              }}
            >
              Accept invitation
            </Button>
            <Link on={() => send({ type: 'decline' })}>Decline</Link>
          </>
        )
      ) : (
        <Button tone="gold" on={() => send({ type: 'invite' })}>
          {'Invite ' + name}
        </Button>
      )}
    </>
  )
  switch (route.screen) {
    case 'Profile':
      return <ProfileEditor />
    case 'Journal':
      return <Journal />
    case 'Capture':
      return <Capture />
    case 'Feedback':
      return <Reflection />
    case 'History':
      return <History />
    case 'Start':
      return (
        <>
          <Title
            label="Your guided journey"
            hint="One prompt a month. Start where you are, with room to skip or change things."
          >
            {v.program.name}
          </Title>
          <Field label="Start month (YYYY-MM)" value={month} set={setMonth} />
          <Button
            tone="gold"
            on={async () => {
              if (!validDate(month + '-01'))
                return alert('Use a valid month, for example 2027-03.')
              if (await send({ type: 'start', date: month + '-01' }))
                go('Connect')
            }}
          >
            Choose this month
          </Button>
        </>
      )
    case 'Account':
      if (remote)
        return (
          <>
            <Title label="My account">{v.name}</Title>
            <Button on={() => go('Profile')}>Profile and sharing</Button>
            <Button tone="outline" on={() => go('Connect')}>
              Connection settings
            </Button>
            <Button tone="outline" on={remote.logout}>
              Sign out
            </Button>
            {allowed('planning.preferences', remote.grants) && (
              <PreferencesCard />
            )}
            <AccountControls />
          </>
        )
      return (
        <>
          <Title
            label="Demo accounts"
            hint="Both fictional accounts live in unencrypted local storage. Switching roles is a simulation. Anyone on this device can access both sides. Use sample details only."
          >
            {v.name}’s view
          </Title>
          {swap}
          <Button tone="outline" on={() => go('Connect')}>
            Connection settings
          </Button>
          <T>
            Resetting clears both sample profiles, journals and plans from this
            device.
          </T>
          <Button
            tone={confirm ? 'danger' : 'outline'}
            on={() => (confirm ? reset() : ask(true))}
          >
            {confirm ? 'Confirm reset of both accounts' : 'Reset local demo'}
          </Button>
        </>
      )
    case 'Connect':
      if (remote) return <Connection />
      return (
        <>
          <Title
            label="Connection   /   Local simulation"
            hint="No invitations leave this device. Switch roles to try the other side."
          >
            {v.name} + {name}
          </Title>
          <Card>{connection}</Card>
          {swap}
          <Link on={() => go('Today')}>Continue to Today</Link>
        </>
      )
    case 'Partner':
      return (
        <>
          <Title label="Shared answers">{name}’s profile</Title>
          {!Object.keys(v.partner ?? {}).length && (
            <T>No answers shared yet.</T>
          )}
          {Object.entries(v.partner ?? {}).map(([k, x]) => (
            <Card key={k}>
              <Meta>{k}</Meta>
              <T>{x}</T>
            </Card>
          ))}
        </>
      )
    case 'Memory':
      return (
        <>
          <Title
            label="Your working memory"
            hint="Observations are your impressions. Mark outdated details inactive to exclude them from prompts, or edit and delete them. History stays separate."
          >
            What Twelve remembers
          </Title>
          <Private />
          <Card>
            <Section>Moved recently?</Section>
            <T>
              Retire location-dependent observations and flag upcoming outings
              and local shopping for review. Completed memories stay intact.
            </T>
            <Button
              tone="outline"
              on={async () => {
                if (!confirm) return ask(true)
                if (await send({ type: 'relocate', date: today() })) {
                  ask(false)
                  alert('Location review recorded.')
                }
              }}
            >
              {confirm ? 'Confirm move' : 'Review after a move'}
            </Button>
            {confirm && <Link on={() => ask(false)}>Cancel</Link>}
          </Card>
          <Section>Private observations</Section>
          {v.own.notes
            .filter((n) => !n.idea)
            .map((n) => (
              <Card key={n.id}>
                <Meta>
                  {n.date} · {n.active ? 'Current' : 'Outdated'}
                </Meta>
                <T>{n.body}</T>
                {n.local && <Meta>Location dependent</Meta>}
                {n.corrected && <Meta>Corrected {n.corrected}</Meta>}
                {n.retired && <Meta>Retired {n.retired}</Meta>}
                <Check
                  value={n.active}
                  on={() =>
                    send({ type: 'note', note: { ...n, active: !n.active } })
                  }
                >
                  Use in prompts
                </Check>
                <Link on={() => go('Capture', { note: n })}>
                  Edit or forget
                </Link>
              </Card>
            ))}
          {!v.own.notes.some((n) => !n.idea) && (
            <T>No observations recorded.</T>
          )}
          <Section>Partner sources</Section>
          {linked && (
            <Item title="Currently shared profile" on={() => go('Partner')} />
          )}
          {v.sent
            .filter((r) => r.feedback?.learn)
            .map((r) => (
              <Card key={r.id}>
                <Meta>{r.date} · Authorized feedback</Meta>
                <T>{r.feedback?.note || 'Rating only'}</T>
              </Card>
            ))}
          <Link on={() => go('History')}>Review shared history</Link>
        </>
      )
    default:
      return (
        <>
          <Title label={'Us   /   ' + v.connection}>
            {linked ? v.name + ' + ' + name : 'Your connection'}
          </Title>
          <Columns>
            <Stack>
              <Card style={{ backgroundColor: C.ink, borderColor: C.ink }}>
                <Meta color={C.gold}>Guided program / {v.program.version}</Meta>
                <T size={29} bold color={C.white}>
                  {v.program.name}
                </T>
                <T color={C.paper}>
                  {pretty(v.start, true)} —{' '}
                  {pretty(slotDate(v.start, 11), true)}
                </T>
                <Link light on={() => go('Journey')}>
                  Open journey
                </Link>
              </Card>
              {!linked && (
                <Card>
                  {remote ? (
                    <Button on={() => go('Connect')}>
                      Manage partner invitation
                    </Button>
                  ) : (
                    connection
                  )}
                </Card>
              )}
              <Item
                title="My profile"
                hint="Review answers and choose what to share"
                on={() => go('Profile')}
              />
              {linked && (
                <Item
                  title={'Get to know ' + name}
                  hint="Only the answers shared with you"
                  on={() => go('Partner')}
                />
              )}
            </Stack>
            <Stack gap={4}>
              <Item
                title="Shared memories"
                hint="Reveals and optional feedback"
                on={() => go('History')}
              />
              <Item
                title="What Twelve remembers"
                hint="Review or forget observations"
                on={() => go('Memory')}
              />
              <Item title="Connection settings" on={() => go('Connect')} />
              <Item
                title={remote ? 'Account' : 'Demo accounts'}
                hint={
                  remote
                    ? 'Profile and sign out'
                    : 'Switch partners or reset local data'
                }
                on={() => go('Account')}
              />
            </Stack>
          </Columns>
        </>
      )
  }
}
