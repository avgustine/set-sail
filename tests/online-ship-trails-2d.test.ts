import assert from 'node:assert/strict'
import test from 'node:test'
import { createOnlineShipTrails2D } from '../src/game/network/online-ship-trails-2d.ts'

type TrailContext = Parameters<ReturnType<typeof createOnlineShipTrails2D>['draw']>[0]

class RecordingContext implements TrailContext {
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  globalAlpha = 1
  alphas: number[] = []
  translations: [number, number][] = []
  private readonly alphaStack: number[] = []

  save(): void { this.alphaStack.push(this.globalAlpha) }
  restore(): void { this.globalAlpha = this.alphaStack.pop() ?? 1 }
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  rotate(_angle: number): void {}
  beginPath(): void {}
  moveTo(_x: number, _y: number): void { }
  quadraticCurveTo(_cpx: number, _cpy: number, _x: number, _y: number): void { }
  stroke(): void { this.alphas.push(this.globalAlpha) }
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
  assert.equal(context.alphas.length, 4)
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

test('a faster ship produces a stronger bow wave ahead of its movement', () => {
  // Arrange
  const slowTrails = createOnlineShipTrails2D()
  const fastTrails = createOnlineShipTrails2D()
  const slowContext = new RecordingContext()
  const fastContext = new RecordingContext()
  const players = new Map([['ship', { scale: 1 }]])
  const positions = new Map([['ship', { x: 0, z: 0 }]])
  const camera = { x: 0, z: 0 }
  slowTrails.draw(slowContext, players, positions, camera, 10, 800, 600, 0)
  fastTrails.draw(fastContext, players, positions, camera, 10, 800, 600, 0)

  // Act
  positions.set('ship', { x: 0, z: -0.5 })
  slowTrails.draw(slowContext, players, positions, camera, 10, 800, 600, 1000)
  positions.set('ship', { x: 0, z: -4 })
  fastTrails.draw(fastContext, players, positions, camera, 10, 800, 600, 1000)

  // Assert
  assert.ok(fastContext.alphas[0]! > slowContext.alphas[0]!)
  assert.ok(fastContext.translations[0]![1] < 260)
  assert.ok(fastContext.alphas.length > slowContext.alphas.length)
})
