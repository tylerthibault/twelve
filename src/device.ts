// Web stays in-app only. Metro selects device.native.ts in a native build.
export const supportsPush = false
export async function requestDevice(): Promise<string> {
  throw Error('Push requires a configured native build.')
}
