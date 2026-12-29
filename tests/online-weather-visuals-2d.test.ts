import assert from 'node:assert/strict'
import test from 'node:test'
import { drawRain2D } from '../src/game/network/online-rain-2d.ts'
import { lightningBoltIntersectsViewport } from '../src/game/network/online-weather-2d.ts'

type RainContext = Parameters<typeof drawRain2D>[0]

class RecordingContext implements RainContext {
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  strokes: Array<{ style: string, width: number }> = []
  lineCount = 0
  segments: number[][] = []
  private currentX = 0
  private currentY = 0

  save(): void {}
  restore(): void {}
  beginPath(): void {}
  moveTo(x: number, y: number): void {
    this.currentX = x
    this.currentY = y
  }
  lineTo(x: number, y: number): void {
    this.segments.push([this.currentX, this.currentY, x, y])
    this.currentX = x
    this.currentY = y
    this.lineCount++
  }
  stroke(): void {
    this.strokes.push({ style: String(this.strokeStyle), width: this.lineWidth })
  }
}

test('rain draws separate far and near layers with distinct weights', () => {
  // Arrange
  const context = new RecordingContext()

  // Act
  drawRain2D(context, 800, 600, 1, [1, 0], 1, 2)

  // Assert
  assert.equal(context.strokes.length, 2)
  assert.equal(context.lineCount, 55)
  assert.ok(context.strokes[0]!.width < context.strokes[1]!.width)
  assert.notEqual(context.strokes[0]!.style, context.strokes[1]!.style)
})

test('rain streaks drift over time with the wind', () => {
  // Arrange
  const first = new RecordingContext()
  const later = new RecordingContext()

  // Act
  drawRain2D(first, 800, 600, 1, [1, 0], 1, 0)
  drawRain2D(later, 800, 600, 1, [1, 0], 1, 2)

  // Assert
  assert.equal(first.lineCount, later.lineCount)
  assert.notDeepEqual(first.segments, later.segments)
})

test('rain streaks keep falling while gust strength oscillates', () => {
  // Arrange
  const yPositions: number[] = []

  // Act
  for (let time = 0; time <= 30; time += 0.25) {
    const context = new RecordingContext()
    drawRain2D(context, 1_000_000, 10_000_000, 1, [1, 0], 1, time)
    yPositions.push(context.segments[2]![1]!)
  }

  // Assert
  assert.ok(yPositions.every((position, index) => index === 0 || position > yPositions[index - 1]!))
})

test('lightning flash bounds require the bolt to intersect the viewport', () => {
  // Arrange
  const width = 800
  const height = 600
  const pixelsPerUnit = 10

  // Act
  const centered = lightningBoltIntersectsViewport(400, 300, pixelsPerUnit, width, height)
  const partial = lightningBoltIntersectsViewport(-5, 200, pixelsPerUnit, width, height)
  const outside = lightningBoltIntersectsViewport(-30, 200, pixelsPerUnit, width, height)

  // Assert
  assert.equal(centered, true)
  assert.equal(partial, true)
  assert.equal(outside, false)
})