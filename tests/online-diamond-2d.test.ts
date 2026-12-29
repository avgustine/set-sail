import assert from 'node:assert/strict'
import test from 'node:test'
import { drawDiamond } from '../src/game/network/online-diamond-2d.ts'

type DiamondContext = Parameters<typeof drawDiamond>[0]

class RecordingContext implements DiamondContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  globalAlpha = 1
  readonly translations: number[][] = []
  readonly rotations: number[] = []
  moves = 0
  lines = 0
  ellipses = 0
  fills: string[] = []
  strokes = 0
  readonly gradients: Array<{x0:number,y0:number,r0:number,x1:number,y1:number,r1:number}> = []

  save(): void {}
  restore(): void {}
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  rotate(angle: number): void { this.rotations.push(angle) }
  beginPath(): void {}
  moveTo(_x: number, _y: number): void { this.moves++ }
  lineTo(_x: number, _y: number): void { this.lines++ }
  closePath(): void {}
  ellipse(_x: number, _y: number, _rx: number, _ry: number, _rotation: number, _start: number, _end: number): void { this.ellipses++ }
  fill(): void { this.fills.push(String(this.fillStyle)) }
  stroke(): void { this.strokes++ }
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): CanvasGradient {
    this.gradients.push({ x0, y0, r0, x1, y1, r1 })
    return { addColorStop() {} } as unknown as CanvasGradient
  }
}

test('diamond renders facets, border and shimmer', () => {
  // Arrange
  const context = new RecordingContext()

  // Act
  drawDiamond(context, 400, 300, 10, 100, 3)

  // Assert
  assert.deepEqual(context.translations, [[400, 300]])
  assert.ok(context.moves >= 3)
  assert.ok(context.lines >= 8)
  assert.equal(context.ellipses, 2)
  assert.equal(context.strokes, 1)
  assert.equal(context.gradients.length, 2)
  assert.ok(context.gradients.length === 2)
  assert.ok(context.fills.includes('rgba(255, 255, 255, 0.96)'))
})

test('diamond rotates and pulses over time', () => {
  // Arrange
  const first = new RecordingContext()
  const later = new RecordingContext()

  // Act
  drawDiamond(first, 100, 100, 10, 0, 1)
  drawDiamond(later, 100, 100, 10, 900, 1)

  // Assert
  assert.notEqual(first.rotations[0], later.rotations[0])
  assert.equal(first.translations[0]?.[0], later.translations[0]?.[0])
})
