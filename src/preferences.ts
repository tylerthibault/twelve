import type { Plan } from './domain.ts'

export type Preferences = {
  birthday?: string
  anniversary?: string
  budget?: string
}
export function occasions(month: string, prefs: Preferences = {}) {
  const year = month.slice(0, 4)
  return (['birthday', 'anniversary'] as const).flatMap((name) => {
    const when = prefs[name]
    if (!when || when.slice(0, 2) !== month.slice(5, 7)) return []
    const leap = new Date(year + '-03-01T00:00:00Z').getTime() - 86400000
    const date =
      when === '02-29'
        ? new Date(leap).toISOString().slice(0, 10)
        : year + '-' + when
    return [{ name, date }]
  })
}
export function reminderDays(plans: Plan[]) {
  const days = new Set<string>()
  for (const p of plans) {
    if (p.given || p.paused || p.review) continue
    days.add(p.target)
    if (!p.ready)
      for (const t of p.tasks)
        if (
          !t.done &&
          (!t.after ||
            p.tasks.some((parent) => parent.id === t.after && parent.done))
        )
          days.add(t.due)
  }
  return Array.from(days).sort()
}
