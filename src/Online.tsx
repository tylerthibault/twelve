import { requestDevice, supportsPush } from './device'
import { providerContext } from './domain'
import { unchanged } from './sync'
import { allowed, required, type Grants } from './features'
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
import { type Scope, type Command, type Kind, type Profile } from './domain'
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

type Data = {
  grants: Grants
  pushAvailable: boolean
  pushEnabled: boolean
  verified: boolean
  mail: boolean
  scope: Scope
  revision: number
  ai: boolean
  code?: string
}
export type AIResponse = {
  ideas: { title: string; kind: Kind; why: string }[]
  questions: string[]
}
type Action = 'decline' | 'invite' | 'revoke' | 'accept' | 'disconnect'
export type Remote = {
  grants: Grants
  pushAvailable: boolean
  pushEnabled: boolean
  reminders: (enabled: boolean) => Promise<void>
  revision: number
  mail: boolean
  verified: boolean
  clear: () => Promise<void>
  saveDraft: (profile: Profile, previous?: Profile) => Promise<unknown>
  connect: (action: Action, code?: string) => Promise<string | undefined>
  refresh: () => Promise<void>
  logout: () => Promise<void>
  ai: boolean
}
const web = Platform.OS === 'web'
const tokenKey = 'twelve.session.v1'
const base = web ? '' : process.env.EXPO_PUBLIC_API_URL
class Conflict extends Error {}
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
    if (response.status === 409 && path === 'me')
      throw new SignedOut('Account changed. Sign in again.')
    if (response.status === 409) throw new Conflict(json.error)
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
  const running = useRef(false),
    generation = useRef(0),
    reading = useRef(false)
  const live = useRef<Data | null>(null)
  function replace(next: Data | null) {
    live.current = next
    set(next)
    if (!next) {
      first(false)
      setEmail('')
      setPassword('')
      setName('')
      toggle(false)
    }
  }
  async function guard<T>(fn: () => Promise<T>) {
    if (running.current) throw Error('Another change is saving.')
    running.current = true
    ++generation.current
    try {
      const result = await fn()
      message('')
      return result
    } catch (e) {
      if (e instanceof SignedOut) {
        replace(null)
        if (!web) await SecureStore.deleteItemAsync(tokenKey)
      }
      throw e
    } finally {
      running.current = false
    }
  }
  async function refresh() {
    if (running.current || reading.current) return
    const ticket = ++generation.current
    reading.current = true
    try {
      const data = await api<Data>('me', undefined, live.current?.scope.user)
      if (ticket !== generation.current) return
      if (live.current && live.current.scope.user !== data.scope.user)
        first(false)
      replace(data)
      message('')
    } catch (e) {
      if (ticket !== generation.current) return
      if (e instanceof SignedOut) {
        replace(null)
        if (!web) await SecureStore.deleteItemAsync(tokenKey)
      } else {
        // Do not keep a revoked profile or feedback visible through a network outage.
        const old = live.current
        if (old)
          replace({
            ...old,
            scope: {
              ...old.scope,
              partner: undefined,
              partnerName: 'your partner',
              received: [],
              sent: [],
            },
          })
        message('Could not refresh. Check the API connection and retry.')
      }
    } finally {
      reading.current = false
    }
  }
  useEffect(() => {
    void refresh()
    const recheck = () => {
      if (!running.current) {
        reading.current = false
        void refresh()
      }
    }
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') recheck()
    })
    if (web) {
      window.addEventListener('pageshow', recheck)
      window.addEventListener('popstate', recheck)
    }
    return () => {
      generation.current++
      sub.remove()
      if (web) {
        window.removeEventListener('pageshow', recheck)
        window.removeEventListener('popstate', recheck)
      }
    }
  }, [])
  useEffect(() => {
    if (!account) return
    const t = setInterval(() => {
      if (
        web
          ? document.visibilityState === 'visible'
          : AppState.currentState === 'active'
      )
        void refresh()
    }, 5000)
    return () => clearInterval(t)
  }, [account?.scope.user])
  async function commit(c: Command, base: Data) {
    const key = required(c)
    if (key && !allowed(key, base.grants)) throw Error('Feature unavailable.')
    let current = live.current
    const conflict =
      'This item changed elsewhere. Your edit was not saved. Keep a copy and reopen it to compare.'
    if (
      !current ||
      (base !== current &&
        (base.revision !== current.revision ||
          base.scope.space !== current.scope.space ||
          base.scope.user !== current.scope.user) &&
        !unchanged(base.scope, current.scope, c))
    )
      throw Error(conflict)
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        replace(
          await api<Data>(
            'command',
            { revision: current.revision, command: c },
            base.scope.user,
          ),
        )
        return
      } catch (e) {
        if (!(e instanceof Conflict)) throw e
        const latest = await api<Data>('me', undefined, base.scope.user)
        replace(latest)
        if (attempt || !unchanged(base.scope, latest.scope, c))
          throw Error(conflict)
        current = latest
      }
    }
  }
  async function submit() {
    ++generation.current
    reading.current = false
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
        await api('logout', {}, account?.scope.user)
        if (!web) await SecureStore.deleteItemAsync(tokenKey)
        replace(null)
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
    saveDraft: (profile, previous) =>
      api(
        'draft',
        { profile, previous, space: account?.scope.space },
        account?.scope.user,
      ),
    ai: !!account?.ai,
    grants: account?.grants ?? {},
    pushAvailable:
      !!account?.pushAvailable &&
      supportsPush &&
      allowed('reminders.push', account?.grants),
    pushEnabled: !!account?.pushEnabled,
    reminders: async (enabled) => {
      const details = enabled
        ? {
            token: await requestDevice(),
            zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          }
        : {}
      if (
        !account ||
        live.current?.scope.user !== account.scope.user ||
        live.current.scope.space !== account.scope.space
      )
        throw Error('Sign in again.')
      await guard(async () =>
        replace(
          await api<Data>(
            'reminders',
            { enabled, ...details },
            account.scope.user,
          ),
        ),
      )
    },
    revision: account?.revision ?? 0,
    verified: !!account?.verified,
    mail: !!account?.mail,
    clear: async () => {
      ++generation.current
      replace(null)
      if (!web) await SecureStore.deleteItemAsync(tokenKey)
    },
    connect: (action, code) =>
      guard(async () => {
        const next = await api<Data>(
          'connect',
          {
            action,
            code,
            space: action === 'disconnect' ? account?.scope.space : undefined,
          },
          account?.scope.user,
        )
        replace({ ...next, code: undefined })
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
          (c) => guard(() => commit(c, account)),
          remote,
          !account.scope.own.complete && (setup || !!account.scope.own.draft),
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
            {!signup && <Recover email={email} />}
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
        a === 'accept' || a === 'decline' ? answer.trim() : undefined,
      )
      set(result ?? '')
      if (a === 'decline') {
        edit('')
        alert('Invitation declined. No answers were shared.')
      }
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
            {invite && v.connection === 'pending' && (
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
            <Link on={() => action('decline')}>
              Decline and invalidate code
            </Link>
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
  const contextKey = JSON.stringify([
    title,
    slot,
    remote?.revision,
    v.user,
    v.space,
  ])
  const current = useRef(contextKey)
  current.current = contextKey
  useEffect(() => {
    confirm(false)
  }, [contextKey])
  if (
    !remote?.ai ||
    !allowed(title === undefined ? 'ideas.ai' : 'planning.ai', remote.grants)
  )
    return null
  const preview = providerContext(v, {
    slot,
    title,
    task: title === undefined ? 'ideas' : 'questions',
  })
  async function run() {
    if (!confirmed) return confirm(true)
    busy(true)
    try {
      const answer = await api<AIResponse>(
        'ai',
        {
          task: title === undefined ? 'ideas' : 'questions',
          slot,
          title,
          requestId: Crypto.randomUUID(),
          consent: true,
          revision: remote!.revision,
        },
        v.user,
      )
      if (current.current === contextKey) onResult(answer)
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
          Send these details to OpenAI once?{'\n'}
          {preview.theme.join(' · ')}
          {'\n'}
          {title ? title + '\n' : ''}
          {preview.observations.map((o) => o.date + ' · ' + o.text + '\n')}
          {preview.history.map((h) => h.date + ' · ' + h.kind + '\n')}
          Partner profile and feedback stay in Twelve.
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

function Recover({ email }: { email: string }) {
  const [open, toggle] = useState(false),
    [value, code] = useState(''),
    [pw, password] = useState(''),
    [status, show] = useState('')
  async function send(reset: boolean) {
    try {
      await api(
        reset ? 'reset' : 'recover',
        reset ? { code: value.trim(), password: pw } : { email },
      )
      if (reset) {
        password('')
        code('')
      }
      show(
        reset
          ? 'Password changed. Sign in again.'
          : 'If this address is verified, check your email for a code valid for 15 minutes.',
      )
    } catch (e) {
      show((e as Error).message)
    }
  }
  if (!open) return <Link on={() => toggle(true)}>Forgot password?</Link>
  return (
    <Card>
      <T>Enter your verified email above.</T>
      <Button on={() => send(false)}>Request reset code</Button>
      <Field label="Reset code" value={value} set={code} />
      <Field
        label="New password (12+ characters)"
        value={pw}
        set={password}
        secret
      />
      <Button on={() => send(true)}>Reset password</Button>
      {!!status && <T>{status}</T>}
      <Link
        on={() => {
          password('')
          code('')
          toggle(false)
        }}
      >
        Close recovery
      </Link>
    </Card>
  )
}

export function AccountControls() {
  const { remote, v } = useApp()
  const [pw, password] = useState(''),
    [status, show] = useState(''),
    [value, code] = useState(''),
    [confirm, erase] = useState(''),
    [data, display] = useState(''),
    [deleting, ask] = useState(false)
  if (!remote) return null
  async function run(action: 'verify' | 'confirm' | 'export' | 'delete') {
    show('')
    display('')
    try {
      const result = await api(
        'account/' + action,
        action === 'verify'
          ? {}
          : action === 'confirm'
            ? { code: value.trim() }
            : action === 'export'
              ? { password: pw }
              : { password: pw, confirmation: confirm },
        v.user,
      )
      password('')
      code('')
      if (action === 'verify')
        show('Check your email for a code valid for 15 minutes.')
      if (action === 'confirm') await remote!.refresh()
      if (action === 'delete') await remote!.clear()
      if (action === 'export') {
        const text = JSON.stringify(result, null, 2)
        if (web) {
          const url = URL.createObjectURL(
            new Blob([text], { type: 'application/json' }),
          )
          const a = document.createElement('a')
          a.href = url
          a.download = 'twelve-private.json'
          a.click()
          setTimeout(() => URL.revokeObjectURL(url), 15000)
          show('Keep this private file safe.')
        } else display(text)
      }
    } catch (e) {
      show((e as Error).message)
    }
  }
  return (
    <>
      <Card>
        <Meta>Discreet reminders</Meta>
        <T>
          Today shows upcoming actions.{' '}
          {remote.pushEnabled
            ? 'Device reminders are on for one signed-in device.'
            : remote.pushAvailable
              ? 'Opt in to one generic check-in on a due day at 9 am local time. Your device token and time zone are saved until sign-out or opt-out.'
              : 'Device delivery is off. Check Today for upcoming actions.'}
        </T>
        {(remote.pushEnabled || remote.pushAvailable) && (
          <Button
            tone="outline"
            on={async () => {
              try {
                await remote.reminders(!remote.pushEnabled)
              } catch (e) {
                show((e as Error).message)
              }
            }}
          >
            {remote.pushEnabled
              ? 'Turn off device reminders'
              : 'Allow device reminders'}
          </Button>
        )}
      </Card>
      <Card>
        <Meta>Email verification</Meta>
        {remote.verified ? (
          <T>Email verified</T>
        ) : remote.mail ? (
          <Stack>
            <T>Verify your email to enable password recovery.</T>
            <Button on={() => run('verify')}>Send verification code</Button>
            <Field label="Verification code" value={value} set={code} />
            <Button on={() => run('confirm')}>Verify email</Button>
          </Stack>
        ) : (
          <T>
            Email delivery is off. Verification and password recovery are
            unavailable.
          </T>
        )}
      </Card>
      <Card>
        <Meta>Your private data</Meta>
        <T>
          Includes your current and archived records. Keep your copy private.
        </T>
        <Field label="Current password" value={pw} set={password} secret />
        <Button tone="outline" on={() => run('export')}>
          Export my data
        </Button>
        {!!data && (
          <>
            <Text selectable>{data}</Text>
            <Link on={() => display('')}>Hide export</Link>
          </>
        )}
        {deleting ? (
          <Stack>
            <T>
              Deleting permanently removes your account, workspaces and shared
              contributions. Your partner is disconnected and their own
              workspace is archived. Type DELETE to confirm.
            </T>
            <Field label="Type DELETE" value={confirm} set={erase} />
            <Button
              tone="danger"
              disabled={confirm !== 'DELETE' || !pw}
              on={() => run('delete')}
            >
              Permanently delete my account
            </Button>
            <Link
              on={() => {
                ask(false)
                erase('')
                password('')
              }}
            >
              Keep my account
            </Link>
          </Stack>
        ) : (
          <Link on={() => ask(true)}>Delete account</Link>
        )}
      </Card>
      {!!status && <T>{status}</T>}
    </>
  )
}
