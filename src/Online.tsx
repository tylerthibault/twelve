import { allowed } from './features'
import React, { useState, useEffect, useRef, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  View,
  Text,
  AppState,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import * as Crypto from 'expo-crypto'
import { type Scope, type Command, type Kind } from './domain'
import {
  Button,
  C,
  Card,
  Field,
  Link,
  Logo,
  Meta,
  Stack,
  T,
  Title,
  useApp,
} from './ui'

type Data = { scope: Scope; revision: number; ai: boolean; code?: string }
export type AIResponse = {
  ideas: { title: string; kind: Kind; why: string }[]
  questions: string[]
}
type Action = 'invite' | 'revoke' | 'accept' | 'disconnect'
export type Remote = {
  connect: (action: Action, code?: string) => Promise<string | undefined>
  refresh: () => Promise<void>
  logout: () => Promise<void>
  ai: boolean
}
const web = Platform.OS === 'web'
const tokenKey = 'twelve.session.v1'
const base = web ? '' : process.env.EXPO_PUBLIC_API_URL
class SignedOut extends Error {}
async function api<T>(
  path: string,
  body?: object,
  viewer?: string,
): Promise<T> {
  if (!web && !base?.startsWith('https://'))
    throw Error(
      'Set EXPO_PUBLIC_API_URL to the HTTPS app origin for native builds.',
    )
  const token = web ? null : await SecureStore.getItemAsync(tokenKey)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 32000)
  try {
    const response = await fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-Twelve': '1',
        ...(viewer ? { 'X-Twelve-Viewer': viewer } : {}),
        'Content-Type': 'application/json',
        ...(!web ? { 'X-Twelve-Native': '1' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      credentials: web ? 'same-origin' : 'omit',
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    if (response.status === 401 && path !== 'login')
      throw new SignedOut('Session expired. Sign in again.')
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw Error('API missing. Serve the built web app from the Twelve API.')
    const json = await response.json()
    if (!response.ok) throw Error(json.error || 'Request failed.')
    return json
  } finally {
    clearTimeout(timer)
  }
}
export function Online({
  render,
}: {
  render: (
    v: Scope,
    run: (c: Command) => Promise<void>,
    remote: Remote,
    setup: boolean,
  ) => ReactNode
}) {
  const [account, set] = useState<Data | null>()
  const [error, message] = useState('')
  const [signup, toggle] = useState(false)
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState('')
  const [working, busy] = useState(false)
  const [setup, first] = useState(false)
  const running = useRef(false)
  async function guard<T>(fn: () => Promise<T>) {
    if (running.current) throw Error('Another change is saving.')
    running.current = true
    try {
      const result = await fn()
      message('')
      return result
    } catch (e) {
      if (e instanceof SignedOut) {
        set(null)
        if (!web) await SecureStore.deleteItemAsync(tokenKey)
      }
      throw e
    } finally {
      running.current = false
    }
  }
  async function refresh() {
    try {
      await guard(async () => set(await api<Data>('me')))
    } catch (e) {
      if (!(e instanceof SignedOut))
        message('Could not refresh. Check the API connection and retry.')
    }
  }
  useEffect(() => {
    void refresh()
  }, [])
  useEffect(() => {
    if (!account) return
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active' && !running.current) void refresh()
    })
    return () => sub.remove()
  }, [account])
  async function submit() {
    busy(true)
    message('')
    try {
      const result = await api<{ token?: string }>(
        signup ? 'register' : 'login',
        { email, password, ...(signup ? { name } : {}) },
      )
      if (!web) {
        if (!result.token) throw Error('Native session could not be created.')
        await SecureStore.setItemAsync(tokenKey, result.token)
      }
      setPassword('')
      first(signup)
      await refresh()
    } catch (e) {
      message((e as Error).message)
    } finally {
      busy(false)
    }
  }
  async function logout() {
    try {
      await guard(async () => {
        await api('logout', {})
        if (!web) await SecureStore.deleteItemAsync(tokenKey)
        set(null)
        setEmail('')
        setName('')
        toggle(false)
        first(false)
      })
    } catch {
      message('Could not confirm sign-out. Reconnect and try again.')
    }
  }
  const remote: Remote = {
    refresh,
    logout,
    ai: !!account?.ai,
    connect: (action, code) =>
      guard(async () => {
        const next = await api<Data>(
          'connect',
          { action, code },
          account?.scope.user,
        )
        set({ scope: next.scope, revision: next.revision, ai: next.ai })
        return next.code
      }),
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      {!!error && (
        <View style={{ padding: 12, backgroundColor: C.rust }}>
          <T color={C.white}>{error}</T>
          <Link light on={refresh}>
            Refresh account
          </Link>
        </View>
      )}
      {account === undefined ? (
        <ActivityIndicator style={{ flex: 1 }} color={C.ink} />
      ) : account ? (
        render(
          account.scope,
          (c) =>
            guard(async () => {
              set(
                await api<Data>(
                  'command',
                  {
                    revision: account.revision,
                    command: c,
                  },
                  account.scope.user,
                ),
              )
            }),
          remote,
          setup,
        )
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={{ backgroundColor: C.ink, padding: 20 }}>
            <Logo />
          </View>
          <Stack
            style={{
              maxWidth: 540,
              width: '100%',
              alignSelf: 'center',
              padding: 24,
              paddingTop: 42,
            }}
            gap={22}
          >
            <Title
              label="01 — 12   /   A year of knowing you"
              hint="A little more attention, one month at a time."
            >
              {signup ? 'Start your journey.' : 'Welcome back.'}
            </Title>
            <Card>
              {signup && (
                <Field label="First name" value={name} set={setName} />
              )}
              <Field label="Email" value={email} set={setEmail} email />
              <Field
                label="Password"
                value={password}
                set={setPassword}
                secret
              />
              {signup && (
                <T size={14}>
                  Choose at least 12 characters. Each partner needs their own
                  account.
                </T>
              )}
              <Button tone="gold" disabled={working} on={submit} icon="next">
                {working
                  ? 'Please wait…'
                  : signup
                    ? 'Create account'
                    : 'Sign in'}
              </Button>
            </Card>
            <Link
              on={() => {
                setPassword('')
                message('')
                toggle(!signup)
              }}
            >
              {signup ? 'Already registered? Sign in' : 'Create an account'}
            </Link>
          </Stack>
        </ScrollView>
      )}
    </View>
  )
}
export function Connection() {
  const { v, remote, go, alert } = useApp()
  const [invite, set] = useState(''),
    [answer, edit] = useState('')
  const [confirm, ask] = useState(false)
  if (!remote) return null
  async function action(a: Action) {
    try {
      const result = await remote!.connect(
        a,
        a === 'accept' ? answer.trim() : undefined,
      )
      set(result ?? '')
      ask(false)
      if (a === 'accept' || a === 'disconnect') go('Us')
    } catch (e) {
      alert((e as Error).message)
    }
  }
  return (
    <Stack>
      <Title label={'Partner connection   /   ' + v.connection}>
        {v.name}
        {v.partner ? ' + ' + v.partnerName : ''}
      </Title>
      {v.partner ? (
        <Card>
          <T>
            Disconnecting removes shared access for both accounts and archives
            both private workspaces. Archived records are not currently
            accessible in the app. A new connection starts fresh.
          </T>
          <Button
            tone={confirm ? 'danger' : 'outline'}
            on={() => (confirm ? action('disconnect') : ask(true))}
          >
            {confirm ? 'Confirm disconnect' : 'Disconnect'}
          </Button>
        </Card>
      ) : (
        <>
          <Card>
            <T bold size={21}>
              Invite your partner
            </T>
            <T>
              Share a single-use code privately with your partner. Whoever
              accepts within 24 hours can see your selected profile answers.
              Review sharing before inviting.
            </T>
            {invite && (
              <Text
                selectable
                style={{ fontSize: 15, color: C.ink, fontFamily: 'Mono' }}
              >
                {invite}
              </Text>
            )}
            <Button tone="gold" on={() => action('invite')}>
              {v.connection === 'pending'
                ? 'Replace invitation'
                : 'Create invitation'}
            </Button>
            {v.connection === 'pending' && (
              <Link on={() => action('revoke')}>Revoke invitation</Link>
            )}
          </Card>
          <Card>
            <Field
              label="Partner’s invitation code"
              set={edit}
              value={answer}
            />
            <T>
              Accept only a code you received directly from your partner. You’ll
              join their start month and share your selected answers.
            </T>
            <Button on={() => action('accept')}>Accept invitation</Button>
          </Card>
        </>
      )}
      <Link on={remote.refresh}>Refresh connection</Link>
      <Link on={() => go('Today')}>Continue to Today</Link>
    </Stack>
  )
}
export function Assistant({
  slot,
  title,
  onResult,
}: {
  slot: number
  title?: string
  onResult: (r: AIResponse) => void
}) {
  const { remote, alert, v } = useApp()
  const [confirmed, confirm] = useState(false),
    [loading, busy] = useState(false)
  if (!remote?.ai || !allowed(title === undefined ? 'ideas.ai' : 'planning.ai'))
    return null
  async function run() {
    if (!confirmed) return confirm(true)
    busy(true)
    try {
      onResult(
        await api<AIResponse>(
          'ai',
          {
            task: title === undefined ? 'ideas' : 'questions',
            slot,
            title,
            requestId: Crypto.randomUUID(),
            consent: true,
          },
          v.user,
        ),
      )
    } catch (e) {
      alert((e as Error).message)
    } finally {
      busy(false)
      confirm(false)
    }
  }
  return (
    <Card>
      <Meta>Optional / AI</Meta>
      {confirmed && (
        <T>
          This sends the theme, the gesture title if entered, excerpts from your
          two most recent active observations, and the dates and categories of
          up to two past gestures to OpenAI. Review your journal before
          continuing.
        </T>
      )}
      <Button tone="outline" disabled={loading} on={run}>
        {loading
          ? 'Thinking…'
          : confirmed
            ? 'Allow this request'
            : title === undefined
              ? 'Suggest more ideas'
              : 'Suggest planning questions'}
      </Button>
      {confirmed && !loading && (
        <Link on={() => confirm(false)}>Use local prompts instead</Link>
      )}
    </Card>
  )
}
