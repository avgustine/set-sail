import assert from 'node:assert/strict'
import test from 'node:test'
import { sampleWaves } from '../src/game/world/waves.ts'

test('waves change over time and stay within their combined amplitude', () => {
  const first = sampleWaves(3, -7, 0)
  const later = sampleWaves(3, -7, 2)
  assert.notEqual(first.height, later.height)
  for (let time = 0; time < 20; time += 0.1) {
    assert.ok(Math.abs(sampleWaves(3, -7, time).height) <= 0.46)
  }
})

test('wave slopes match the change in height in both directions', () => {
  const { slopeX, slopeZ } = sampleWaves(5, -2, 3)
  const step = 0.0001
  const dx = (sampleWaves(5 + step, -2, 3).height - sampleWaves(5 - step, -2, 3).height) / (2 * step)
  const dz = (sampleWaves(5, -2 + step, 3).height - sampleWaves(5, -2 - step, 3).height) / (2 * step)
  assert.ok(Math.abs(slopeX - dx) < 1e-8)
  assert.ok(Math.abs(slopeZ - dz) < 1e-8)
})
