import assert from 'node:assert/strict'
import test from 'node:test'
import { drawHealthHeart } from '../src/game/network/online-health-heart-2d.ts'

type HeartContext = Parameters<typeof drawHealthHeart>[0]

class RecordingContext implements HeartContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  shadowColor = ''
  shadowBlur = 0
  translations: number[][] = []
  scales: number[][] = []
  curves = 0
  fills = 0
  strokes = 0

  save(): void {}
  restore(): void {}
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  scale(x: number, y: number): void { this.scales.push([x, y]) }
  beginPath(): void {}
  moveTo(_x: number, _y: number): void {}
  bezierCurveTo(_cp1x: number, _cp1y: number, _cp2x: number, _cp2y: number, _x: number, _y: number): void {
    this.curves++
  }
  lineTo(_x: number, _y: number): void {}
  closePath(): void {}
  fill(): void { this.fills++ }
  stroke(): void { this.strokes++ }
  clip(): void {}
  createLinearGradient(): CanvasGradient {
    return { addColorStop() {} } as CanvasGradient
  }
}

test('health heart draws a layered silhouette at the requested position', () => {
  // Arrange
  const context = new RecordingContext()

  // Act
  drawHealthHeart(context, 64, 64)

  // Assert
  assert.deepEqual(context.translations, [[64, 64], [0, 4]])
  assert.deepEqual(context.scales, [[0.54, 0.54]])
  assert.equal(context.curves, 22)
  assert.equal(context.fills, 3)
  assert.equal(context.strokes, 1)
})