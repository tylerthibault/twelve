import AsyncStorage from '@react-native-async-storage/async-storage'
import type { State, User } from './domain'
export type Session = { data: State; user: User }
export interface Store {
  load(): Promise<Session | null>
  save(session: Session | null): Promise<void>
}
const key = 'twelve.demo.v1'
let pending = Promise.resolve()
// A serial queue prevents an older write from restoring data after a reset.
export const demoStore: Store = {
  async load() {
    const raw = await AsyncStorage.getItem(key)
    if (!raw) return null
    const session = JSON.parse(raw)
    if (session?.data?.version !== 1 || !session.data.people?.[session.user])
      throw Error('Invalid demo data.')
    return session
  },
  save(session) {
    const value = JSON.stringify(session)
    pending = pending
      .catch(() => {})
      .then(() =>
        session
          ? AsyncStorage.setItem(key, value)
          : AsyncStorage.removeItem(key),
      )
    return pending
  },
}
