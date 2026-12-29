import { z } from 'zod'
import { validDate, profileFields } from '../src/domain.ts'
const id = z
  .string()
  .regex(/^[a-z0-9]{8,64}$/)
  .refine((s) => !(s in Object.prototype))
const text = z.string().max(2000)
const date = z.string().refine(validDate)
const slot = z.number().int().min(0).max(11)
const flag = z.boolean()
const task = z.strictObject({
  id,
  text,
  due: date,
  after: id.optional(),
  done: flag,
})
const plan = z.strictObject({
  id,
  slot,
  title: text,
  kind: z.enum(['Gift', 'Experience', 'Act of care', 'Words']),
  target: date,
  details: z.record(z.string().max(160), text),
  ready: flag,
  paused: flag,
  review: date.optional(),
  tasks: z.array(task).max(80),
})
const field = z.enum(profileFields)
export const draft = z.strictObject({
  space: z.string().uuid(),
  previous: z.partialRecord(field, text).optional(),
  profile: z.partialRecord(field, text),
})
export const command = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('preferences'),
    prefs: z.strictObject({
      birthday: z.string().max(5).optional(),
      anniversary: z.string().max(5).optional(),
      budget: z.string().max(10).optional(),
    }),
  }),
  z.strictObject({
    type: z.literal('profile'),
    profile: z.partialRecord(field, text),
    share: z.array(field).max(profileFields.length),
  }),
  z.strictObject({ type: z.enum(['start', 'relocate']), date }),
  z.strictObject({
    type: z.literal('note'),
    note: z.strictObject({
      id,
      body: text,
      date,
      idea: flag,
      active: flag,
      local: flag.optional(),
      corrected: date.optional(),
      retired: date.optional(),
    }),
  }),
  z.strictObject({ type: z.enum(['forget', 'cancel']), id }),
  z.strictObject({ type: z.literal('save'), plan }),
  z.strictObject({ type: z.literal('skip'), slot }),
  z.strictObject({ type: z.enum(['move', 'give']), id, date }),
  z.strictObject({ type: z.literal('reveal'), id, summary: text }),
  z.strictObject({
    type: z.literal('respond'),
    id,
    feedback: z
      .strictObject({
        rating: z.number().int().min(0).max(5),
        note: text,
        share: flag,
        learn: flag,
      })
      .optional(),
  }),
])
export const request = z.strictObject({
  revision: z.number().int().nonnegative(),
  command,
})
export const credentials = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(128),
})
export const registration = credentials.extend({
  name: z.string().trim().min(1).max(32),
})
