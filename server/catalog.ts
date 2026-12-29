import { z } from 'zod'
import type { Db } from './db.ts'
const slug = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/)
const label = z.string().trim().min(1).max(100)
export const template = z.strictObject({
  id: slug,
  name: label,
  purpose: z.string().trim().max(480).optional(),
  steps: z
    .array(z.tuple([label, z.string().trim().min(1).max(500)]))
    .length(12),
})
export async function manage(
  db: Db,
  operation: string,
  key?: string,
  doc?: unknown,
) {
  // This identity may only edit program content. Never accept a participant ID.
  if (operation === 'list')
    return {
      versions: (
        await db.query(
          'SELECT v.version,c.version IS NOT NULL AS published,v.content,v.published_at FROM program_versions v LEFT JOIN program_current c USING(version) ORDER BY v.version DESC',
        )
      ).rows,
      drafts: (
        await db.query(
          'SELECT slug,modified_at FROM program_drafts ORDER BY slug',
        )
      ).rows,
    }
  const name = slug.parse(key)
  if (operation === 'save') {
    const content = template.parse(doc)
    await db.query(
      'INSERT INTO program_drafts(slug,content) VALUES($1,$2) ON CONFLICT(slug) DO UPDATE SET content=excluded.content,modified_at=now()',
      [name, content],
    )
    return content
  }
  if (operation === 'discard')
    return (await db.query('DELETE FROM program_drafts WHERE slug=$1', [name]))
      .rowCount
  const {
    rows: [draft],
  } = await db.query(
    'SELECT content FROM program_drafts WHERE slug=$1 FOR UPDATE',
    [name],
  )
  if (!draft) throw Error('Unknown draft')
  const content = template.parse(draft.content)
  if (operation === 'preview') return content
  if (operation !== 'publish')
    throw Error('Expected list, save, preview, discard or publish')
  await db.query('SELECT pg_advisory_xact_lock(120004)')
  const {
    rows: [item],
  } = await db.query(
    'INSERT INTO program_versions(content) VALUES($1) RETURNING version',
    [content],
  )
  await db.query('UPDATE program_current SET version=$1 WHERE singleton', [
    item.version,
  ])
  await db.query('DELETE FROM program_drafts WHERE slug=$1', [name])
  return item
}
