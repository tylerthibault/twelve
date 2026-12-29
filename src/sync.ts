import type { Scope, Command } from './domain.ts'

// Compare the document on which the edit was based. A revision alone cannot
// distinguish a new connection from a concurrent edit on a second device.
export function unchanged(a: Scope, b: Scope, c: Command) {
  if (a.user !== b.user || a.space !== b.space) return false
  const equal = (x: unknown, y: unknown) =>
    JSON.stringify(x) === JSON.stringify(y)
  switch (c.type) {
    case 'save':
    case 'move':
    case 'cancel':
    case 'give': {
      const id = c.type === 'save' ? c.plan.id : c.id
      return (
        equal(
          a.own.plans.find((p) => p.id === id),
          b.own.plans.find((p) => p.id === id),
        ) &&
        (c.type !== 'save' ||
          a.own.skipped.includes(c.plan.slot) ===
            b.own.skipped.includes(c.plan.slot))
      )
    }
    case 'note':
    case 'forget': {
      const id = c.type === 'note' ? c.note.id : c.id
      return equal(
        a.own.notes.find((n) => n.id === id),
        b.own.notes.find((n) => n.id === id),
      )
    }
    case 'preferences':
      return equal(a.own.prefs, b.own.prefs)
    case 'profile':
      return (
        a.connection === b.connection &&
        a.own.complete === b.own.complete &&
        equal(a.own.profile, b.own.profile) &&
        equal(a.own.share, b.own.share)
      )
    case 'respond':
      return equal(
        a.received.find((x) => x.id === c.id),
        b.received.find((x) => x.id === c.id),
      )
    case 'skip':
      return a.own.skipped.includes(c.slot) === b.own.skipped.includes(c.slot)
    default:
      return false
  }
}
