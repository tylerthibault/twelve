// Operators supply a private, authenticated mail relay. Never log its payload.
export type Mail = (m: {
  to: string
  purpose: 'verify' | 'reset'
  code: string
}) => Promise<void>
export function mailRelay(): Mail | undefined {
  const endpoint = process.env.MAIL_RELAY_URL,
    key = process.env.MAIL_RELAY_KEY
  if (!endpoint || !key || !endpoint.startsWith('https://')) return
  return async (m) => {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify(m),
    })
    if (!response.ok) throw Error('Delivery unavailable')
  }
}
