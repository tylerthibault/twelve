import React from 'react'
import { View, ScrollView, useWindowDimensions } from 'react-native'
import {
  program,
  two,
  slotDate,
  today,
  pretty,
  status,
  type Plan,
} from './domain'
import {
  Button,
  Card,
  C,
  Columns,
  Icon,
  Item,
  Link,
  Logo,
  Meta,
  Private,
  Row,
  Section,
  Stack,
  T,
  Tap,
  Title,
  useApp,
  useWide,
} from './ui'

export function Welcome({ begin }: { begin: (sample: boolean) => void }) {
  const wide = useWide(),
    width = useWindowDimensions().width
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ backgroundColor: C.ink }}>
        <Row
          style={{
            alignSelf: 'center',
            maxWidth: 1180,
            width: '100%',
            justifyContent: 'space-between',
            paddingHorizontal: wide ? 46 : 22,
            paddingVertical: 18,
          }}
        >
          <Logo />
          <Meta color={C.paper}>Local demo</Meta>
        </Row>
      </View>
      <View style={{ backgroundColor: C.rust }}>
        <View
          style={{
            alignSelf: 'center',
            maxWidth: 1180,
            width: '100%',
            paddingHorizontal: wide ? 46 : 22,
            paddingVertical: wide ? 68 : 34,
          }}
        >
          <Columns style={{ alignItems: 'center', gap: wide ? 60 : 26 }}>
            <Stack gap={wide ? 24 : 18}>
              <View
                style={{
                  alignSelf: 'flex-start',
                  padding: 7,
                  backgroundColor: C.ink,
                }}
              >
                <Meta color={C.paper}>01 — 12 / A year together</Meta>
              </View>
              <T
                size={wide ? 66 : width < 365 ? 39 : 47}
                bold
                color={C.white}
                heading
              >
                A year of{'\n'}knowing you.
              </T>
              <T
                size={wide ? 20 : 17}
                color={C.white}
                style={{ maxWidth: 480 }}
              >
                Notice the little things. Turn them into one meaningful gesture
                for your partner each month.
              </T>
              <Row wrap gap={20}>
                <Button on={() => begin(true)} tone="gold" icon="next">
                  Explore the demo
                </Button>
                <Link light on={() => begin(false)}>
                  Start from scratch
                </Link>
              </Row>
            </Stack>
            <View
              style={{
                borderTopWidth: 1,
                borderColor: C.paper,
                paddingTop: 12,
              }}
            >
              <Row
                style={{ justifyContent: 'space-between', marginBottom: 14 }}
              >
                <Meta color={C.white}>The monthly journey</Meta>
                <Meta color={C.white}>12 / 12</Meta>
              </Row>
              <View style={{ flexWrap: 'wrap', flexDirection: 'row', gap: 0 }}>
                {program.steps.map((_, i) => (
                  <View key={i} style={{ width: '25%', padding: 1 }}>
                    <View
                      style={{
                        backgroundColor:
                          i === 0 ? C.gold : i === 11 ? C.ink : C.paper,
                        padding: wide ? 14 : 9,
                        height: wide ? 90 : 44,
                        justifyContent: 'space-between',
                      }}
                    >
                      <T
                        size={wide ? 31 : 18}
                        bold
                        color={i === 11 ? C.paper : C.ink}
                      >
                        {two(i + 1)}
                      </T>
                      {wide && (
                        <View
                          style={{
                            height: 2,
                            width: i === 0 ? 35 : 12,
                            backgroundColor: i === 11 ? C.paper : C.ink,
                          }}
                        />
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </View>
          </Columns>
        </View>
      </View>
      <Stack
        gap={28}
        style={{
          maxWidth: 1180,
          width: '100%',
          alignSelf: 'center',
          padding: wide ? 46 : 22,
        }}
      >
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 24 }}>
          {[
            [
              'Notice',
              'Save something they mentioned in your private journal.',
            ],
            ['Plan', 'Choose your own way to show you listened.'],
            [
              'Reflect',
              'After you share, give them room to say what mattered.',
            ],
          ].map(([label, hint], i) => (
            <Stack
              key={label}
              gap={8}
              style={{
                flex: wide ? 1 : undefined,
                borderTopWidth: 2,
                borderColor: [C.rust, C.olive, C.ink][i],
                paddingTop: 13,
              }}
            >
              <Meta>0{i + 1}</Meta>
              <T bold size={23}>
                {label}
              </T>
              <T color={C.sub}>{hint}</T>
            </Stack>
          ))}
        </View>
        <T size={14} color={C.sub}>
          Sample couple only. Alex and Sam share this device’s local storage.
          Anyone with access can switch roles. Please use fictional details.
        </T>
      </Stack>
    </ScrollView>
  )
}
function upcoming(plans: Plan[]) {
  return plans
    .filter((p) => !p.given && !p.review && !p.paused && !p.ready)
    .flatMap((p) =>
      p.tasks
        .filter(
          (t) =>
            !t.done &&
            (!t.after || p.tasks.find((a) => a.id === t.after)?.done),
        )
        .map((t) => ({ t, p })),
    )
    .sort((a, b) => a.t.due.localeCompare(b.t.due))
}
function Actions({ compact = false }: { compact?: boolean }) {
  const { v, go } = useApp(),
    all = upcoming(v.own.plans)
  return (
    <Stack gap={4}>
      <Section num={compact ? '02' : undefined}>Up next</Section>
      {!all.length && (
        <T color={C.sub} style={{ marginVertical: 15 }}>
          Nothing needs your attention right now.
        </T>
      )}
      {all.slice(0, compact ? 2 : undefined).map(({ t, p }) => (
        <Item
          key={t.id}
          label={(t.due < today() ? 'Review · ' : '') + pretty(t.due)}
          title={t.text}
          hint={p.title}
          on={() => go('Checklist', { slot: p.slot })}
        />
      ))}
      {compact && <Link on={() => go('Actions')}>See all actions</Link>}
    </Stack>
  )
}
export function Home() {
  const { v, go, slot, route, send } = useApp(),
    wide = useWide()
  const { own, start, name: user, program } = v
  const index = route.slot ?? slot
  const p = own.plans.find((a) => a.slot === index)
  const task = p && upcoming([p])[0]?.t
  const skipped = own.skipped.includes(index)
  const [theme, prompt] = program.steps[index]
  const count = own.plans.filter((a) => a.given).length
  const received = v.received.find((r) => !r.feedback)
  const open = () => go(p ? 'Checklist' : 'Month', { slot: index })
  const progress = (
    <Stack gap={10}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Meta>Your journey</Meta>
        <T bold size={14}>
          {count} of 12 given
        </T>
      </Row>
      <Row gap={3}>
        {program.steps.map((_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 9,
              backgroundColor: own.plans.some((a) => a.slot === i && a.given)
                ? C.olive
                : i === slot
                  ? C.gold
                  : '#D9CEB5',
            }}
          />
        ))}
      </Row>
    </Stack>
  )
  switch (route.screen) {
    case 'Actions':
      return (
        <>
          <Title
            label="Personal reminders"
            hint="Open steps appear here when their prerequisites are complete. Reminders stay inside this demo."
          >
            Upcoming actions
          </Title>
          <Private />
          <Actions />
          {own.plans
            .filter((x) => !x.given && !x.paused)
            .sort((a, b) => a.target.localeCompare(b.target))
            .map((a) => (
              <Item
                key={a.id}
                label={'Delivery · ' + pretty(a.target)}
                title={a.title}
                hint={status(a)}
                on={() => go('Checklist', { slot: a.slot })}
              />
            ))}
        </>
      )
    case 'Journey':
      return (
        <>
          <Title
            label={'Journey   /   Month ' + two(slot + 1)}
            hint="Follow a prompt or go your own way. Plan ahead at your pace."
          >
            {program.name}
          </Title>
          {progress}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', margin: -5 }}>
            {program.steps.map(([name], i) => {
              const plan = own.plans.find((a) => a.slot === i),
                active = i === slot
              const text = plan
                ? status(plan)
                : own.skipped.includes(i)
                  ? 'Skipped'
                  : 'Open'
              const color = active ? C.white : C.ink
              return (
                <View
                  key={i}
                  style={{ width: wide ? '25%' : '50%', padding: 5 }}
                >
                  <Tap
                    on={() => go('Month', { slot: i })}
                    label={two(i + 1) + ' ' + name}
                    style={{
                      backgroundColor: active ? C.rust : C.card,
                      borderColor: active ? C.rust : C.line,
                      borderWidth: 1,
                      minHeight: 195,
                      flex: 1,
                      padding: 14,
                      justifyContent: 'space-between',
                      gap: 14,
                    }}
                  >
                    <Stack gap={6}>
                      <Meta color={color}>
                        {pretty(slotDate(start, i), true)}
                      </Meta>
                      <Row wrap gap={5}>
                        <T size={34} bold color={color}>
                          {two(i + 1)}
                        </T>
                        {active && <Meta color={color}>Now</Meta>}
                      </Row>
                      <T size={16} color={color} bold>
                        {name}
                      </T>
                    </Stack>
                    <Meta color={active ? C.white : C.olive}>{text}</Meta>
                  </Tap>
                </View>
              )
            })}
          </View>
        </>
      )
    case 'Month':
      return (
        <>
          <Title
            label={
              'Month ' +
              two(index + 1) +
              '   /   ' +
              pretty(slotDate(start, index), true)
            }
            hint={prompt}
          >
            {theme}
          </Title>
          {p ? (
            <Card>
              <Private />
              <Meta>
                {status(p)} · {pretty(p.target)}
              </Meta>
              <T size={24} bold>
                {p.title}
              </T>
              <Button on={open} icon="next">
                View gesture
              </Button>
            </Card>
          ) : (
            <>
              {!skipped && (
                <>
                  <Button
                    tone="gold"
                    on={() => go('Ideas', { slot: index })}
                    icon="next"
                  >
                    Explore ideas
                  </Button>
                  <Button on={() => go('Plan', { slot: index })}>
                    Create my own gesture
                  </Button>
                  <Link on={() => go('Capture')}>Log an observation</Link>
                </>
              )}
              <Button
                tone="outline"
                on={() => send({ type: 'skip', slot: index })}
              >
                {skipped ? 'Reopen this month' : 'Skip this month'}
              </Button>
            </>
          )}
        </>
      )
    default:
      return (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T heading size={wide ? 36 : 28} bold>
              Hi, {user}.
            </T>
            <Meta>{pretty(today())} / Today</Meta>
          </Row>
          {own.plans
            .filter((p) => p.review)
            .map((p) => (
              <Card key={p.id}>
                <Item
                  title="Review after a move"
                  hint={p.title}
                  on={() => go('Checklist', { slot: p.slot })}
                />
              </Card>
            ))}
          {v.connection !== 'linked' && (
            <Card>
              <Item
                title={
                  v.connection === 'pending'
                    ? 'Partner invitation pending'
                    : 'Connect with your partner'
                }
                hint="You can keep planning privately."
                on={() => go('Connect')}
              />
            </Card>
          )}
          <Columns>
            <Stack gap={22}>
              <Stack
                gap={20}
                style={{ backgroundColor: C.rust, padding: wide ? 32 : 22 }}
              >
                <Row style={{ justifyContent: 'space-between' }}>
                  <Meta color={C.white}>Month {two(slot + 1)} / 12</Meta>
                  <Meta color={C.white}>
                    {pretty(slotDate(start, slot), true)}
                  </Meta>
                </Row>
                <T size={wide ? 43 : 33} bold color={C.white}>
                  {theme}
                </T>
                <T color={C.white} size={17}>
                  {prompt}
                </T>
                <Stack
                  gap={8}
                  style={{
                    paddingTop: 17,
                    borderTopWidth: 1,
                    borderColor: '#E4B5A8',
                  }}
                >
                  <Meta color={C.white}>
                    {p
                      ? status(p) + (task ? ' · ' + pretty(task.due) : '')
                      : skipped
                        ? 'Skipped'
                        : 'Your next step'}
                  </Meta>
                  <T color={C.white} bold size={19}>
                    {p?.given
                      ? p.summary
                        ? 'You shared this moment.'
                        : 'Given. Your details are still private.'
                      : p?.paused
                        ? 'Come back whenever you’re ready.'
                        : (task?.text ??
                          p?.title ??
                          (skipped
                            ? 'A little room to breathe.'
                            : 'Choose a gesture for this month.'))}
                  </T>
                </Stack>
                <Button on={open} tone="gold" icon="next">
                  {p
                    ? p.given
                      ? 'View gesture'
                      : 'Continue plan'
                    : 'View this month'}
                </Button>
              </Stack>
              {progress}
              <Button on={() => go('Capture')} tone="outline" icon="plus">
                Log observation
              </Button>
            </Stack>
            <Stack gap={25}>
              {received && (
                <Card>
                  <Meta>Shared with you</Meta>
                  <T bold size={19}>
                    {received.summary}
                  </T>
                  <Button on={() => go('Feedback', { id: received.id })}>
                    Reflect together
                  </Button>
                </Card>
              )}
              <Stack gap={3}>
                <Section num="01">Your gesture</Section>
                <Item
                  label={p ? status(p) : 'This month'}
                  title={p?.title ?? 'Find a little inspiration'}
                  hint={
                    p
                      ? 'Target · ' + pretty(p.target)
                      : 'Start with what you noticed.'
                  }
                  on={open}
                />
              </Stack>
              <Actions compact />
              <Card style={{ backgroundColor: C.olive, borderColor: C.olive }}>
                <Meta color={C.white}>03 / Private journal</Meta>
                <T color={C.white} size={19} bold>
                  {own.notes.find((n) => !n.idea)?.body ??
                    'What made your partner smile today?'}
                </T>
                <Link light on={() => go('Journal')}>
                  Open journal
                </Link>
              </Card>
            </Stack>
          </Columns>
        </>
      )
  }
}
