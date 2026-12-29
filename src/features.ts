import type { Command } from './domain.ts'

// Availability (provider configured, mic present) is separate from access.
// Security, consent, disconnection and feedback withdrawal are unconditional.
export const freeFeatures = {
  'journal.capture': true,
  'journey.plan': true,
  'ideas.ai': true,
  'planning.ai': true,
  'profile.dictation': true,
  'planning.preferences': true,
  'reminders.push': true,
  'journey.feedback': true,
  'journey.reveal': true,
}
export type Grants = Partial<Record<Feature, boolean>>
export type Feature = keyof typeof freeFeatures
export function allowed(
  key: Feature,
  grants: Partial<Record<Feature, boolean>> = freeFeatures,
) {
  return grants[key] === true
}
export function required(c: Command): Feature | undefined {
  if (c.type === 'note') return 'journal.capture'
  if (c.type === 'preferences') return 'planning.preferences'
  if (c.type === 'respond' && c.feedback?.share) return 'journey.feedback'
  if (c.type === 'reveal') return 'journey.reveal'
  if (['save', 'give', 'move', 'start', 'skip'].includes(c.type))
    return 'journey.plan'
}
