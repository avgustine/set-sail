import assert from 'node:assert/strict'
import test from 'node:test'
import { drawCloudRain2D, drawRain2D } from '../src/game/network/online-rain-2d.ts'
import {
    cloudPuffLayout, cloudPuffScale, cloudSpriteOpacity, cloudVariantForCell, lightningBoltIntersectsViewport,
} from '../src/game/network/online-weather-2d.ts'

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

test('cloud rain is emitted below rainy cloud anchors only', () => {
    // Arrange
    const context = new RecordingContext()
    const cloud = { x: 120, y: 80, size: 60, density: 1, seed: 3 }

    // Act
    drawCloudRain2D(context, 800, 600, [cloud], [0, 0], 0, 1)

    // Assert
    assert.equal(context.strokes.length, 1)
    assert.ok(context.lineCount > 0)
    assert.ok(context.segments.every(([x, y]) => x >= 120 - 22 && x <= 120 + 22 && y >= 80 + 13))
})

test('cloud rain draws nothing without rainy cloud anchors', () => {
    // Arrange
    const context = new RecordingContext()

    // Act
    drawCloudRain2D(context, 800, 600, [], [0, 0], 0, 1)

    // Assert
    assert.equal(context.strokes.length, 0)
})

test('cloud sprite variants stay stable per world cell while adding variety', () => {
    // Arrange
    const cells = Array.from({ length: 16 }, (_, index) => [index, index * 3] as const)

    // Act
    const variants = cells.map(([column, row]) => cloudVariantForCell(column, row))

    // Assert
    assert.equal(cloudVariantForCell(5, 15), cloudVariantForCell(5, 15))
    assert.ok(variants.every((variant) => variant >= 0 && variant < 8))
    assert.ok(new Set(variants).size > 1)
})

test('cloud puff gradients stay inside the cached sprite bounds', () => {
    // Arrange
    const layouts = []

    // Act
    for (let variant = 0; variant < 8; variant++) {
        for (let puffCount = 4; puffCount <= 7; puffCount++) {
            for (let puff = 0; puff < puffCount; puff++) {
                layouts.push(cloudPuffLayout(variant, puff, puffCount))
            }
        }
    }

    // Assert
    assert.ok(layouts.every(({ x, y, radius }) =>
        x - radius >= 5 && x + radius <= 187 && y - radius >= 5 && y + radius <= 107))
})

test('cloud puff scale stays subtle and changes with its phase', () => {
    // Arrange
    const scales = Array.from({ length: 14 }, (_, time) => cloudPuffScale(time, 0.7, 0.075))

    // Act
    const distinctScales = new Set(scales.map((scale) => scale.toFixed(3)))

    // Assert
    assert.ok(scales.every((scale) => scale >= 0.925 && scale <= 1.075))
    assert.ok(distinctScales.size > 3)
})

test('cloud opacity remains visible in light overcast and strengthens for storms', () => {
    // Arrange
    const lightCloud = cloudSpriteOpacity(0.08, 0, false, 0)
    const stormCloud = cloudSpriteOpacity(0.08, 0, true, 0.8)
    const denseStormCloud = cloudSpriteOpacity(1, 1, true, 1)

    // Act
    const values = [lightCloud, stormCloud, denseStormCloud]

    // Assert
    assert.ok(lightCloud >= 0.28)
    assert.ok(stormCloud > lightCloud)
    assert.equal(denseStormCloud, 0.82)
    assert.ok(values.every((opacity) => opacity <= 0.82))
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