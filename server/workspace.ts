import { schedule } from './reminders.ts'
import {
  act,
  view,
  type Command,
  type Person,
  type State,
  type Plan,
  type Program,
} from '../src/domain.ts'
import { Problem, type Db } from './db.ts'
export const blank = (): Person => ({
  profile: {},
  share: [],
  plans: [],
  notes: [],
  skipped: [],
  responses: {},
  complete: false,
})
export async function loadSpace(db: Db, uid: string) {
  const {
    rows: [a],
  } = await db.query(
    `SELECT a.program_version,pv.content,a.id,a.verified_at,a.space,a.revision,a.display_name,a.partner,a.start_date::text AS start,
 a.invite_expires>now() AS pending,b.display_name AS partner_name,j.document,
 p.profile,p.reveals,p.reactions
 FROM accounts a JOIN program_versions pv ON pv.version=a.program_version LEFT JOIN journals j ON j.owner_id=a.id AND j.space=a.space
 LEFT JOIN accounts b ON a.partner=b.id AND b.partner=a.id
 LEFT JOIN publications p ON p.owner_id=b.id AND p.space=b.space
 WHERE a.id=$1 FOR UPDATE OF a`,
    [uid],
  )
  const own: Person = a.document ?? blank()
  const visible = blank()
  visible.profile = a.profile ?? {}
  visible.share = Object.keys(visible.profile) as Person['share']
  visible.responses = a.reactions ?? {}
  // Only deliberately published summaries can appear on this side.
  visible.plans = (a.reveals ?? []).map(
    (r: Pick<Plan, 'id' | 'given' | 'summary'>) => r,
  )
  const peer: string = a.partner ?? 'unlinked'
  const state: State = {
    version: 1,
    people: { [uid]: own, [peer]: visible },
    start: a.start,
    connection: a.partner ? 'linked' : a.pending ? 'pending' : 'separate',
    inviter: a.pending ? uid : undefined,
  }
  const scope = {
    ...view(state, uid, peer),
    program: { ...a.content, version: a.program_version } as Program,
    space: a.space as string,
    name: a.display_name as string,
    partnerName: (a.partner_name ?? 'your partner') as string,
  }
  return {
    scope,
    state,
    peer,
    verified: !!a.verified_at,
    revision: a.revision as number,
    space: a.space as string,
  }
}
export async function dispatch(
  db: Db,
  uid: string,
  revision: number,
  c: Command,
) {
  const r = await loadSpace(db, uid)
  if (r.revision !== revision)
    throw new Problem(409, 'Your account changed. Refresh before editing.')
  if (c.type === 'start' && r.state.connection === 'linked')
    throw new Problem(409, 'The shared journey has already started.')
  let state: State
  try {
    state = act(r.state, uid, c, r.peer)
  } catch (e) {
    throw new Problem(422, (e as Error).message)
  }
  const own = state.people[uid]
  if (own.notes.length > 1500 || JSON.stringify(own).length > 1500000)
    throw new Problem(413, 'Journal storage limit reached.')
  await schedule(db, uid, own.plans)
  const profile = Object.fromEntries(own.share.map((k) => [k, own.profile[k]]))
  const reveals = own.plans
    .filter((p) => p.given && p.summary)
    .map(({ id, given, summary }) => ({ id, given, summary }))
  const reactions = Object.fromEntries(
    Object.entries(own.responses).filter(([, f]) => f.share),
  )
  await db.query(
    `INSERT INTO journals(owner_id,space,document) VALUES($1,$2,$3) ON CONFLICT(owner_id,space) DO UPDATE SET document=excluded.document,updated_at=now()`,
    [uid, r.space, own],
  )
  await db.query(
    `INSERT INTO publications(owner_id,space,profile,reveals,reactions) VALUES($1,$2,$3,$4,$5)
 ON CONFLICT(owner_id,space) DO UPDATE SET profile=excluded.profile,reveals=excluded.reveals,reactions=excluded.reactions`,
    [uid, r.space, profile, JSON.stringify(reveals), reactions],
  )
  await db.query(
    'UPDATE accounts SET start_date=$2,revision=revision+1 WHERE id=$1',
    [uid, state.start],
  )
}
