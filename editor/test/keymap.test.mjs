import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { parseKeymap, serializeKeymap, parseBindingChunks, rawFor, insertLayer, removeLayer, makeLayerNode } from '../public/keymap.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
// Stable fixture (copied from a Lily58 variant) so parser tests don't break
// whenever a real keymap is edited.
const keymapPath = path.resolve(here, 'fixtures/lily58.keymap')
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

test('makeLayerNode produces a parseable node', () => {
  const node = makeLayerNode('layer_3', 58)
  const text = `/ {\n keymap {\n${node}\n };\n};`
  const layers = parseKeymap(text)
  assert.equal(layers.length, 1)
  assert.equal(layers[0].name, 'layer_3')
  assert.equal(layers[0].bindings.bindings.length, 58)
  assert.equal(rawFor(layers[0].bindings.bindings[0]), '&trans')
  assert.equal(rawFor(layers[0].sensor.bindings.bindings[0]), '&inc_dec_kp C_VOL_UP C_VOL_DN')
})

test('insertLayer appends a layer and round-trips', () => {
  const layers = parseKeymap(original)
  const text = insertLayer(original, layers, 'layer_3', 58)
  const reparsed = parseKeymap(text)
  assert.equal(reparsed.length, 4)
  assert.equal(reparsed[3].name, 'layer_3')
  assert.equal(reparsed[3].bindings.bindings.length, 58)
  assert.equal(serializeKeymap(text, reparsed), text)
})

test('removeLayer removes a layer and round-trips', () => {
  const layers = parseKeymap(original)
  const text = removeLayer(original, layers, 1) // remove lower_layer
  const reparsed = parseKeymap(text)
  assert.equal(reparsed.length, 2)
  assert.deepEqual(reparsed.map(l => l.name), ['default_layer', 'raise_layer'])
  assert.equal(serializeKeymap(text, reparsed), text)
})

test('removeLayer keeps exactly one blank line between remaining layers', () => {
  const layers = parseKeymap(original)
  const text = removeLayer(original, layers, 1)
  // default_layer's `};` is followed by a single blank line before raise_layer
  assert.match(text, /\};\n\n {8}raise_layer/)
})
