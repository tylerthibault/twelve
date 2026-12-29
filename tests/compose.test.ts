import assert from 'node:assert/strict'
import { lstatSync, readFileSync } from 'node:fs'
import test from 'node:test'

test('Coolify default and legacy Compose files are regular and byte-identical', () => {
  const files = ['docker-compose.yaml', 'docker-compose.yml'].map(
    (name) => new URL('../' + name, import.meta.url),
  )
  for (const file of files) assert.ok(lstatSync(file).isFile())
  assert.deepEqual(readFileSync(files[0]), readFileSync(files[1]))
})
