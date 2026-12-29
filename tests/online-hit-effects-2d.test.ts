import assert from 'node:assert/strict'
import test from 'node:test'
import {
  drawProjectileHitEffects, drawShipDestructionEffects, explosionDuration, sinkingDuration,
} from '../src/game/network/online-hit-effects-2d.ts'
import type { ProjectileHitEffect, ShipDestructionEffect } from '../src/game/network/online-hit-effects-2d.ts'
import type { ShipDrawingContext } from '../src/game/network/online-ships-2d.ts'

type HitContext = Parameters<typeof drawProjectileHitEffects>[0] & ShipDrawingContext

class RecordingContext implements HitContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  lineJoin: CanvasRenderingContext2D['lineJoin'] = 'miter'
  globalAlpha = 1
  textAlign: CanvasRenderingContext2D['textAlign'] = 'start'
  font = ''
  arcs: [number, number, number][] = []
  lineSegments = 0
  private readonly alphaStack: number[] = []

  save(): void { this.alphaStack.push(this.globalAlpha) }
  restore(): void { this.globalAlpha = this.alphaStack.pop() ?? 1 }
  translate(_x: number, _y: number): void {}
  rotate(_angle: number): void {}
  scale(_x: number, _y: number): void {}
  beginPath(): void {}
  arc(x: number, y: number, radius: number): void { this.arcs.push([x, y, radius]) }
  moveTo(_x: number, _y: number): void {}
  lineTo(_x: number, _y: number): void { this.lineSegments++ }
  quadraticCurveTo(_cpx: number, _cpy: number, _x: number, _y: number): void {}
  closePath(): void {}
  ellipse(_x: number, _y: number, _radiusX: number, _radiusY: number): void {}
  stroke(): void {}
  fill(): void {}
  fillRect(_x: number, _y: number, _width: number, _height: number): void {}
  strokeRect(_x: number, _y: number, _width: number, _height: number): void {}
  fillText(_text: string, _x: number, _y: number): void {}
  setLineDash(_segments: number[]): void {}
}

test('chest hits show a fading burst at the server hit location', () => {
  const context = new RecordingContext()
  const effects: ProjectileHitEffect[] = [{ x: 10, z: -5, startedAt: 100, targetType: 'chest' }]
  const camera = { x: 0, z: 0 }

  drawProjectileHitEffects(context, effects, camera, 10, 800, 600, 100)
  assert.deepEqual(context.arcs.map(([x, y]) => [x, y]), [[500, 250], [500, 250]])
  assert.equal(effects.length, 1)

  drawProjectileHitEffects(context, effects, camera, 10, 800, 600, 500)
  assert.equal(effects.length, 0)
})

test('ship explosions use a larger impact burst', () => {
  const context = new RecordingContext()
  const effects: ProjectileHitEffect[] = [{
    x: 0, z: 0, startedAt: 0, targetType: 'ship', destruction: 'explosion',
  }]

  drawProjectileHitEffects(context, effects, { x: 0, z: 0 }, 10, 800, 600, 0)

  assert.equal(context.lineSegments, 12)
  assert.match(String(context.strokeStyle), /255, 151, 77/)
  assert.equal(effects.length, 1)
})

test('ship destruction animations keep sinking wrecks until they fade and then clean up', () => {
  const context = new RecordingContext()
  const effects: ShipDestructionEffect[] = [{
    targetId: 'player',
    destruction: 'sinking',
    ship: { x: 4, z: -2, angle: 0.4, scale: 1.3, stage: 1 },
    startedAt: 100,
  }]

  const active = drawShipDestructionEffects(context, effects, { x: 0, z: 0 }, 10, 800, 600, 2100)
  assert.ok(active.has('player'))
  assert.equal(effects.length, 1)
  assert.ok(context.arcs.length > 0)

  const expired = drawShipDestructionEffects(
    context, effects, { x: 0, z: 0 }, 10, 800, 600, 100 + sinkingDuration,
  )
  assert.equal(expired.has('player'), false)
  assert.equal(effects.length, 0)
})

test('explosion destruction has a shorter animation than sinking', () => {
  assert.ok(explosionDuration < sinkingDuration)
})
