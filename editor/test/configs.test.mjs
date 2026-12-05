import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONFIGS, defaultFor, getConfig } from '../configs.mjs'

test('discovers the repo variants', () => {
  const slugs = CONFIGS.map((c) => c.slug)
  assert.ok(slugs.includes('lily58-v1'))
  assert.ok(slugs.includes('lily58-v2'))
  assert.ok(slugs.includes('corne-v1'))
})

test('every config has a keymap under config/', () => {
  for (const c of CONFIGS) {
    assert.ok(c.files.keymap, `${c.slug} has a keymap`)
    assert.match(c.files.keymap, /^config\//)
  }
})

test('Lily58 variants expose settings and layout files', () => {
  for (const c of CONFIGS.filter((c) => c.board === 'lily58')) {
    assert.ok(c.files.conf, `${c.slug} has a conf file`)
    assert.ok(c.files.layout, `${c.slug} has a layout file`)
  }
})

test('Corne only exposes the keymap file', () => {
  const corne = getConfig('corne-v1')
  assert.deepEqual(Object.keys(corne.files), ['keymap'])
})

test('defaults resolve to the first variant per board', () => {
  assert.equal(defaultFor('lily58').slug, 'lily58-v1')
  assert.equal(defaultFor('corne').slug, 'corne-v1')
  assert.equal(defaultFor('nope'), undefined)
})
