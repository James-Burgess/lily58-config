import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { parseKeymap, serializeKeymap, parseBindingChunks, rawFor } from '../public/keymap.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const keymapPath = path.resolve(here, '../../config/lily58.keymap')
const original = readFileSync(keymapPath, 'utf8')

test('round-trips the repo keymap byte-for-byte', () => {
  const layers = parseKeymap(original)
  assert.equal(serializeKeymap(original, layers), original)
})

test('parses three layers of 58 keys', () => {
  const layers = parseKeymap(original)
  assert.equal(layers.length, 3)
  for (const layer of layers) {
    assert.equal(layer.bindings.bindings.length, 58)
  }
})

test('parses sensor-bindings on every layer', () => {
  const layers = parseKeymap(original)
  for (const layer of layers) {
    assert.ok(layer.sensor, `${layer.name} has sensor-bindings`)
    assert.equal(layer.sensor.bindings.bindings.length, 1)
    assert.equal(rawFor(layer.sensor.bindings.bindings[0]), '&inc_dec_kp C_VOL_UP C_VOL_DN')
  }
})

test('only rewrites edited bindings', () => {
  const layers = parseKeymap(original)
  layers[0].bindings.bindings[0] = { behavior: '&kp', params: ['A'], trailing: '' }
  layers[0].sensor.bindings.bindings[0].params[0] = 'C_MUTE'
  const out = serializeKeymap(original, layers)

  assert.ok(out.includes('&kp A'))
  assert.ok(out.includes('&inc_dec_kp C_MUTE C_VOL_DN'))
  // only the two touched lines change
  const before = original.split('\n')
  const after = out.split('\n')
  const changed = after.filter((line, i) => line !== before[i]).length
  assert.equal(changed, 2)
})

test('parseBindingChunks keeps a leading whitespace chunk', () => {
  const chunk = parseBindingChunks('\n  &kp A  &kp B\n')
  assert.equal(chunk.leading, '\n  ')
  assert.deepEqual(chunk.bindings.map(rawFor), ['&kp A', '&kp B'])
})

test('parseBindingChunks handles a binding that starts at position 0', () => {
  const chunk = parseBindingChunks('&inc_dec_kp C_VOL_UP C_VOL_DN')
  assert.equal(chunk.leading, '')
  assert.deepEqual(chunk.bindings.map(rawFor), ['&inc_dec_kp C_VOL_UP C_VOL_DN'])
})
