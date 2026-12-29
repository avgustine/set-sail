import assert from 'node:assert/strict'
import test from 'node:test'
import { drawGoldCoin } from '../src/game/network/online-gold-coin-2d.ts'

type CoinContext = Parameters<typeof drawGoldCoin>[0]

class RecordingContext implements CoinContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  globalAlpha = 1
  translations: number[][] = []
  rotations: number[] = []
  ellipses = 0
  arcs = 0
  fills: string[] = []
  strokes = 0

  save(): void {}
  restore(): void {}
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  rotate(angle: number): void { this.rotations.push(angle) }
  beginPath(): void {}
  moveTo(_x: number, _y: number): void {}
  lineTo(_x: number, _y: number): void {}
  quadraticCurveTo(_cpx: number, _cpy: number, _x: number, _y: number): void {}
  closePath(): void {}
  arc(_x: number, _y: number, _radius: number, _start: number, _end: number): void { this.arcs++ }
  ellipse(_x: number, _y: number, _rx: number, _ry: number, _rotation: number, _start: number, _end: number): void { this.ellipses++ }
  fill(): void { this.fills.push(String(this.fillStyle)) }
  stroke(): void { this.strokes++ }
}

test('gold coin draws border, shine and skull details', () => {
  // Arrange
  const context = new RecordingContext()

  // Act
  drawGoldCoin(context, 400, 300, 10, 100, 3)

  // Assert
  assert.deepEqual(context.translations, [[400, 300]])
  assert.ok(context.arcs >= 5)
  assert.ok(context.arcs >= 5)
  assert.equal(context.strokes, 1)
  assert.ok(context.fills.includes('#dba83a'))
  assert.ok(context.fills.includes('#f4c95a'))
  assert.ok(context.fills.includes('#7a4f28'))
})

test('gold coin rotates and shimmer changes over time', () => {
  // Arrange
  const first = new RecordingContext()
  const later = new RecordingContext()

  // Act
  drawGoldCoin(first, 100, 100, 10, 0, 1)
  drawGoldCoin(later, 100, 100, 10, 900, 1)

  // Assert
  assert.notEqual(first.rotations[0], later.rotations[0])
  assert.equal(first.translations[0]?.[0], later.translations[0]?.[0])
})
