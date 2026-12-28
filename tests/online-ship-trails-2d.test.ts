import assert from 'node:assert/strict'
import test from 'node:test'
import { createOnlineShipTrails2D } from '../src/game/network/online-ship-trails-2d.ts'

type TrailContext = Parameters<ReturnType<typeof createOnlineShipTrails2D>['draw']>[0]

class RecordingContext implements TrailContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  globalAlpha = 1
  alphas: number[] = []
  translations: [number, number][] = []
  private readonly alphaStack: number[] = []

  save(): void { this.alphaStack.push(this.globalAlpha) }
  restore(): void { this.globalAlpha = this.alphaStack.pop() ?? 1 }
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  rotate(_angle: number): void {}
  beginPath(): void {}
  ellipse(
    _x: number,
    _y: number,
    _radiusX: number,
    _radiusY: number,
    _rotation: number,
    _startAngle: number,
    _endAngle: number,
    _counterclockwise?: boolean,
  ): void {}
  fill(): void { this.alphas.push(this.globalAlpha) }
}

test('moving ships leave a wake that fades after they stop', () => {
  const trails = createOnlineShipTrails2D()
  const context = new RecordingContext()
  const players = new Map([['ship', { scale: 1 }]])
  const positions = new Map([['ship', { x: 0, z: 0 }]])
  const camera = { x: 0, z: 0 }

  trails.draw(context, players, positions, camera, 10, 800, 600, 0)
  assert.equal(context.alphas.length, 0)

  positions.set('ship', { x: 0, z: -1 })
  trails.draw(context, players, positions, camera, 10, 800, 600, 1000)
  assert.equal(context.alphas.length, 3)
  assert.ok(context.translations.some(([x, y]) => Math.abs(x - 400) < 0.001 && y > 300))
  const initialOpacity = Math.max(...context.alphas)

  context.alphas.length = 0
  context.translations.length = 0
  trails.draw(context, players, positions, camera, 10, 800, 600, 1200)
  assert.ok(context.alphas.length > 0)
  assert.ok(Math.max(...context.alphas) < initialOpacity)

  context.alphas.length = 0
  trails.draw(context, players, positions, camera, 10, 800, 600, 4000)
  assert.equal(context.alphas.length, 0)
})

test('teleports do not leave a long wake', () => {
  const trails = createOnlineShipTrails2D()
  const context = new RecordingContext()
  const players = new Map([['ship', { scale: 1 }]])
  const positions = new Map([['ship', { x: 0, z: 0 }]])

  trails.draw(context, players, positions, { x: 0, z: 0 }, 10, 800, 600, 0)
  positions.set('ship', { x: 100, z: 0 })
  trails.draw(context, players, positions, { x: 100, z: 0 }, 10, 800, 600, 100)

  assert.equal(context.alphas.length, 0)
})
