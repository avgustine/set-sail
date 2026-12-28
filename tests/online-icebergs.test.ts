import assert from 'node:assert/strict'
import test from 'node:test'
import { drawOnlineIcebergs } from '../src/game/network/online-icebergs-2d.ts'

type IcebergContext = Parameters<typeof drawOnlineIcebergs>[0]

class RecordingContext implements IcebergContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  translations: [number, number][] = []
  ellipses: number[][] = []

  save(): void {}
  restore(): void {}
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  rotate(_angle: number): void {}
  beginPath(): void {}
  moveTo(_x: number, _y: number): void {}
  lineTo(_x: number, _y: number): void {}
  closePath(): void {}
  ellipse(x: number, y: number, radiusX: number, radiusY: number): void {
    this.ellipses.push([x, y, radiusX, radiusY])
  }
  fill(): void {}
  stroke(): void {}
}

test('2D icebergs follow server position and radius', () => {
  const context = new RecordingContext()
  const icebergs = new Map([['ice', { x: 12, z: -8, radius: 3, ttlSeconds: 20 }]])

  drawOnlineIcebergs(context, icebergs, { x: 0, z: 0 }, 10, 800, 600, 0)

  assert.deepEqual(context.translations[0], [520, 227.2])
  assert.equal(context.ellipses.length, 2)
  assert.equal(context.ellipses[0]?.[2], 33.6)
})

test('2D icebergs outside the view and removed from server state are not drawn', () => {
  const context = new RecordingContext()
  const icebergs = new Map([['ice', { x: 1000, z: 1000, radius: 3, ttlSeconds: 20 }]])

  drawOnlineIcebergs(context, icebergs, { x: 0, z: 0 }, 10, 800, 600, 0)
  drawOnlineIcebergs(context, new Map(), { x: 0, z: 0 }, 10, 800, 600, 0)

  assert.equal(context.translations.length, 0)
  assert.equal(context.ellipses.length, 0)
})
