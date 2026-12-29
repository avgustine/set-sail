import assert from 'node:assert/strict'
import test from 'node:test'
import { drawOnlineRumBottles } from '../src/game/network/online-rum-bottles-2d.ts'

type RumContext = Parameters<typeof drawOnlineRumBottles>[0]

class RecordingContext implements RumContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  translations: [number, number][] = []
  rotations: number[] = []

  save(): void {}
  restore(): void {}
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  rotate(angle: number): void { this.rotations.push(angle) }
  beginPath(): void {}
  moveTo(_x: number, _y: number): void {}
  lineTo(_x: number, _y: number): void {}
  quadraticCurveTo(_cpx: number, _cpy: number, _x: number, _y: number): void {}
  closePath(): void {}
  ellipse(_x: number, _y: number, _radiusX: number, _radiusY: number): void {}
  fill(): void {}
  stroke(): void {}
  fillRect(_x: number, _y: number, _width: number, _height: number): void {}
}

test('rum bottles follow server positions and animate in place', () => {
  const bottles = new Map([['rum', { x: 12, z: -8 }]])
  const first = new RecordingContext()
  const later = new RecordingContext()

  drawOnlineRumBottles(first, bottles, { x: 2, z: -3 }, 10, 800, 600, 0)
  drawOnlineRumBottles(later, bottles, { x: 2, z: -3 }, 10, 800, 600, 900)

  assert.deepEqual(first.translations[0], [500, 250])
  assert.deepEqual(later.translations[0], [500, 250])
  assert.notDeepEqual(first.translations[1], later.translations[1])
  assert.notEqual(first.rotations[0], later.rotations[0])
})

test('rum bottles outside the view or removed from server state are not drawn', () => {
  const context = new RecordingContext()
  const bottles = new Map([
    ['visible', { x: 0, z: 0 }],
    ['offscreen', { x: 1000, z: 1000 }],
  ])
  drawOnlineRumBottles(context, bottles, { x: 0, z: 0 }, 10, 800, 600, 0)
  assert.equal(context.rotations.length, 1)

  bottles.delete('visible')
  drawOnlineRumBottles(context, bottles, { x: 0, z: 0 }, 10, 800, 600, 0)
  assert.equal(context.rotations.length, 1)
})
