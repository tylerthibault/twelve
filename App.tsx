import { Online, type Remote } from './src/Online'
import type { Scope } from './src/domain'
import React, { useState, useEffect, useRef } from 'react'
import {
  View,
  ScrollView,
  StatusBar,
  BackHandler,
  useWindowDimensions,
  ActivityIndicator,
  Platform,
} from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { useFonts } from 'expo-font'
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium'
import { demoStore, type Session } from './src/storage'
import {
  act,
  current,
  other,
  seed,
  today,
  view,
  type Command,
  type User,
} from './src/domain'
import {
  Button,
  C,
  Context,
  Icon,
  Logo,
  Meta,
  Row,
  Stack,
  T,
  Tap,
  tabs,
  useWide,
  type Route,
  type Screen,
  type Tab,
} from './src/ui'
import { Welcome, Home } from './src/Home'
import { Planning } from './src/Planning'
import { Personal } from './src/Personal'

export default function App() {
  const [loaded, err] = useFonts({
    Regular: Inter_400Regular,
    Bold: Inter_700Bold,
    Mono: IBMPlexMono_500Medium,
  })
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={C.ink} />
      <SafeAreaView style={{ flex: 1, backgroundColor: C.ink }}>
        {loaded || err ? (
          process.env.EXPO_PUBLIC_DEMO === 'true' ? (
            <Root />
          ) : (
            <Online
              render={(v, run, remote, setup) => (
                <Shell
                  key={v.user + ':' + v.space}
                  {...{ v, run, remote, setup }}
                />
              )}
            />
          )
        ) : (
          <ActivityIndicator style={{ flex: 1 }} color={C.gold} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  )
}

function Root() {
  const [session, setSession] = useState<Session | null>()
  const [failed, setFailed] = useState(false)
  const [saveError, warn] = useState(false)
  const [setup, setSetup] = useState(false)
  useEffect(() => {
    demoStore
      .load()
      .then(setSession)
      .catch(() => setFailed(true))
  }, [])
  function save(next: Session | null) {
    setSession(next)
    demoStore
      .save(next)
      .then(() => warn(false))
      .catch(() => warn(true))
  }
  function begin(sample: boolean) {
    setSetup(!sample)
    save({ data: seed(today(), sample), user: 'Alex' })
  }
  if (failed)
    return (
      <Stack style={{ padding: 26 }}>
        <T color={C.white}>
          The local sample could not be read. Resetting clears both demo
          accounts on this device.
        </T>
        <Button
          on={() => {
            setFailed(false)
            save(null)
          }}
        >
          Reset local data
        </Button>
      </Stack>
    )
  if (session === undefined) return <ActivityIndicator color={C.gold} />
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      {saveError && (
        <T color={C.white} style={{ backgroundColor: C.rust, padding: 12 }}>
          Storage unavailable. Changes may be lost after closing.
        </T>
      )}
      {session ? (
        <Shell
          key={session.user}
          setup={setup}
          v={view(session.data, session.user)}
          run={async (c) =>
            save({ ...session, data: act(session.data, session.user, c) })
          }
          reset={() => save(null)}
          change={(user) => {
            setSetup(false)
            save({ ...session, user })
          }}
        />
      ) : (
        <Welcome begin={begin} />
      )}
    </View>
  )
}
function Shell({
  v,
  run,
  remote,
  setup,
  reset = () => {},
  change = () => {},
}: {
  v: Scope
  run: (c: Command) => Promise<void>
  remote?: Remote
  setup: boolean
  reset?: () => void
  change?: (u: User) => void
}) {
  const user = v.name
  const slot = current(v.start, today())
  const [history, set] = useState<Route[]>(
    setup
      ? [{ screen: 'Us' }, { screen: 'Profile', setup: true }]
      : [{ screen: 'Today' }],
  )
  const route = history[history.length - 1],
    tab = history[0].screen
  const [error, alert] = useState('')
  const wide = useWide()
  const scroll = useRef<ScrollView>(null)
  const key = route.screen + history.length
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false })
    alert('')
  }, [key])
  useEffect(() => {
    if (error) scroll.current?.scrollTo({ y: 0, animated: true })
  }, [error])
  function back() {
    void remote?.refresh()
    set((h) => (h.length > 1 ? h.slice(0, -1) : [{ screen: 'Today' }]))
  }
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (history.length === 1 && tab === 'Today') return false
      back()
      return true
    })
    return () => sub.remove()
  }, [history, tab])
  function go(screen: Screen, options: Omit<Route, 'screen'> = {}) {
    const next = { screen, ...options }
    if (tabs.includes(screen as Tab)) set([next])
    else set((h) => [...h, next])
    alert('')
  }
  // Preserve the original edit basis while background refreshes update the view.
  const editor = useRef({ route, run })
  if (editor.current.route !== route) editor.current = { route, run }
  async function send(c: Command) {
    try {
      const submit = [
        'Plan',
        'Capture',
        'Account',
        'Move',
        'Feedback',
        'Profile',
        'Reveal',
      ].includes(route.screen)
        ? editor.current.run
        : run
      await submit(c)
      alert('')
      return true
    } catch (e) {
      alert((e as Error).message)
      return false
    }
  }
  const menu = (
    <View
      style={{
        flexDirection: wide ? 'column' : 'row',
        gap: wide ? 6 : 0,
        backgroundColor: C.ink,
      }}
    >
      {tabs.map((name, i) => (
        <Tap
          key={name}
          label={name}
          on={() => go(name)}
          selected={tab === name}
          style={{
            flex: wide ? undefined : 1,
            paddingHorizontal: wide ? 14 : 0,
            paddingVertical: wide ? 16 : 10,
            borderTopWidth: wide ? 0 : 3,
            borderTopColor: tab === name ? C.gold : C.ink,
            backgroundColor: wide && tab === name ? '#344761' : C.ink,
          }}
        >
          <View
            style={{
              alignItems: 'center',
              gap: wide ? 14 : 4,
              flexDirection: wide ? 'row' : 'column',
            }}
          >
            <Icon
              name={name}
              size={21}
              color={tab === name ? C.gold : C.white}
            />
            <T
              bold
              size={wide ? 16 : 12}
              color={tab === name ? C.gold : C.white}
            >
              {name}
            </T>
          </View>
        </Tap>
      ))}
    </View>
  )
  const width = useWindowDimensions().width
  return (
    <Context.Provider
      value={{
        v,
        slot,
        route,
        send,
        go,
        back,
        switchUser: change,
        remote,
        reset,
        top: () => scroll.current?.scrollTo({ y: 0, animated: false }),
        alert,
      }}
    >
      <View style={{ backgroundColor: C.ink }}>
        <Row
          style={{
            width: '100%',
            maxWidth: 1310,
            alignSelf: 'center',
            paddingHorizontal: wide ? 38 : 18,
            paddingVertical: 12,
            justifyContent: 'space-between',
          }}
        >
          <Tap on={() => go('Today')} label="Twelve home">
            <Logo />
          </Tap>
          <Row gap={width > 365 ? 18 : 10}>
            {width > 500 && (
              <Meta color={C.paper}>
                {remote
                  ? 'A year of knowing you'
                  : 'Local demo · Sample data only'}
              </Meta>
            )}
            <Tap
              on={() => go('Actions')}
              label="Upcoming actions"
              style={{ padding: 10 }}
            >
              <Icon name="bell" color={C.white} />
            </Tap>
            <Tap
              on={() => go('Account')}
              label={remote ? 'Account' : 'Demo accounts'}
              style={{ padding: 10, borderWidth: 1, borderColor: '#8290A0' }}
            >
              <Row gap={7}>
                <Icon
                  name={remote ? 'Us' : 'switch'}
                  color={C.gold}
                  size={17}
                />
                <T mono size={12} color={C.white}>
                  {user.slice(0, width > 500 ? 16 : 6).toUpperCase()}
                </T>
              </Row>
            </Tap>
          </Row>
        </Row>
      </View>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        {wide && (
          <Stack
            style={{
              width: 212,
              backgroundColor: C.ink,
              padding: 20,
              paddingTop: 36,
              justifyContent: 'space-between',
            }}
          >
            {menu}
            {remote ? (
              <Tap label="Refresh account" on={remote.refresh}>
                <Meta color={C.white}>Refresh account</Meta>
              </Tap>
            ) : (
              <Tap on={() => change(other(user))} label="Switch demo partner">
                <Stack gap={8}>
                  <Meta color={C.gold}>Demo accounts</Meta>
                  <T color={C.white} size={14}>
                    Switch to {other(user)} →
                  </T>
                </Stack>
              </Tap>
            )}
          </Stack>
        )}
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          style={{ flex: 1 }}
          contentContainerStyle={{ alignItems: 'center' }}
        >
          <Stack
            key={key}
            gap={wide ? 26 : 21}
            style={{
              width: '100%',
              maxWidth: history.length === 1 ? 1140 : 790,
              padding: wide ? 40 : 18,
              paddingBottom: 60,
            }}
          >
            {history.length > 1 && (
              <Tap
                label="Back"
                on={back}
                style={{
                  alignSelf: 'flex-start',
                  minHeight: 40,
                  justifyContent: 'center',
                }}
              >
                <Row gap={8}>
                  <Icon name="back" size={18} />
                  <Meta>Back</Meta>
                </Row>
              </Tap>
            )}
            {!!error && (
              <View
                accessibilityRole="alert"
                style={{ backgroundColor: C.rust, padding: 14 }}
              >
                <T color={C.white}>{error}</T>
              </View>
            )}
            {['Today', 'Journey', 'Month', 'Actions'].includes(route.screen) ? (
              <Home />
            ) : ['Ideas', 'Plan', 'Checklist', 'Move', 'Reveal'].includes(
                route.screen,
              ) ? (
              <Planning />
            ) : (
              <Personal />
            )}
            {remote ? (
              <Tap on={remote.refresh} label="Refresh">
                <Meta>Refresh account ↻</Meta>
              </Tap>
            ) : (
              <Tap on={() => go('Account')} label="Local demo settings">
                <Meta>Local demo · {user} · Switch or reset →</Meta>
              </Tap>
            )}
          </Stack>
        </ScrollView>
      </View>
      {!wide && menu}
    </Context.Provider>
  )
}
