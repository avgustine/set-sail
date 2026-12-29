import assert from 'node:assert/strict'
import test from 'node:test'
import { drawOnlineIslands } from '../src/game/network/online-islands-2d.ts'
import { createIslandDecorations, drawIslandDecorations } from '../src/game/network/online-island-vegetation-2d.ts'

type IslandContext = Parameters<typeof drawOnlineIslands>[0]

class RecordingContext implements IslandContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  lineJoin: CanvasRenderingContext2D['lineJoin'] = 'miter'
  globalAlpha = 1
  readonly paths: number[][][] = []
  readonly rotations: number[] = []
  readonly strokes: { color: CanvasRenderingContext2D['strokeStyle'], width: number, path: number[][] }[] = []
  clipCount = 0

  save(): void {}
  restore(): void {}
  beginPath(): void { this.paths.push([]) }
  moveTo(x: number, y: number): void { this.paths.at(-1)!.push([x, y]) }
  lineTo(x: number, y: number): void { this.paths.at(-1)!.push([x, y]) }
  quadraticCurveTo(_cpx: number, _cpy: number, x: number, y: number): void { this.paths.at(-1)!.push([x, y]) }
  closePath(): void {}
  clip(): void { this.clipCount++ }
  translate(_x: number, _y: number): void {}
  rotate(angle: number): void { this.rotations.push(angle) }
  scale(_x: number, _y: number): void {}
  ellipse(_x: number, _y: number, _rx: number, _ry: number, _rotation: number, _start: number, _end: number): void {}
  fillRect(_x: number, _y: number, _width: number, _height: number): void {}
  fill(): void {}
  stroke(): void { this.strokes.push({ color: this.strokeStyle, width: this.lineWidth, path: this.paths.at(-1)! }) }
}

test('island shore uses the exact server vertices relative to the camera', () => {
  // Arrange
  const context = new RecordingContext()
  const islands = new Map([['island', {
    x: 12, z: -8, radius: 5, points: [{ x: -3, z: 0 }, { x: 0, z: -4 }, { x: 5, z: 1 }],
  }]])

  // Act
  drawOnlineIslands(context, islands, { x: 2, z: -3 }, 10, 800, 600)

  // Assert
  assert.deepEqual(context.paths[0], [[470, 250], [500, 210], [550, 260]])
  assert.equal(context.clipCount, 1)
  assert.deepEqual(context.strokes.map(({ color, width }) => [color, width]), [
    ['#668849', 37.5], ['#edce8f', 30], ['#d5ae6a', 7.5],
  ])
  assert.ok(context.strokes.every(({ path }) => path === context.paths[0]))
})

test('a concave bay uses the same clipped shoreline as the outer coast', () => {
  // Arrange
  const context = new RecordingContext()
  const points = [
    { x: -100, z: -80 }, { x: 100, z: -80 }, { x: 100, z: -35 }, { x: -35, z: -35 },
    { x: -35, z: 35 }, { x: 100, z: 35 }, { x: 100, z: 80 }, { x: -100, z: 80 },
  ]
  const islands = new Map([['bay', { x: 0, z: 0, radius: 140, points }]])

  // Act
  drawOnlineIslands(context, islands, { x: 0, z: 0 }, 2, 800, 600)

  // Assert
  assert.equal(context.clipCount, 1)
  assert.equal(context.strokes.length, 3)
  assert.equal(context.strokes[1]?.width, 32)
  assert.deepEqual(context.strokes[1]?.path, points.map(({ x, z }) => [400 + x * 2, 300 + z * 2]))
})

test('islands are culled by their edge and removed islands are not drawn', () => {
  // Arrange
  const context = new RecordingContext()
  const visibleOnly = new RecordingContext()
  const points = [{ x: -3, z: 0 }, { x: 0, z: -4 }, { x: 5, z: 1 }]
  const islands = new Map([
    ['visible-edge', { x: 50, z: 0, radius: 15, points }],
    ['outside', { x: 100, z: 0, radius: 5, points }],
    ['invalid', { x: 0, z: 0, radius: -1, points }],
  ])

  // Act
  drawOnlineIslands(visibleOnly, new Map([['visible-edge', islands.get('visible-edge')!]]),
    { x: 0, z: 0 }, 10, 800, 600)
  drawOnlineIslands(context, islands, { x: 0, z: 0 }, 10, 800, 600)
  drawOnlineIslands(context, new Map(), { x: 0, z: 0 }, 10, 800, 600)

  // Assert
  assert.deepEqual(context.paths[0]?.[0], [870, 300])
  assert.equal(context.paths.length, visibleOnly.paths.length)
})

test('island decorations are deterministic and placed inside the coast', () => {
  // Arrange
  const island = { x: 10, z: 20, radius: 30, points: [
    { x: -20, z: -20 }, { x: 20, z: -20 }, { x: 20, z: 20 }, { x: -20, z: 20 },
  ] }

  // Act
  const decorations = createIslandDecorations(island)
  const repeated = createIslandDecorations(island)

  // Assert
  assert.deepEqual(decorations, repeated)
  assert.ok(decorations.some(({ kind }) => kind === 'palm'))
  assert.ok(decorations.some(({ kind }) => kind === 'bush'))
  assert.ok(decorations.some(({ kind }) => kind === 'sand'))
  assert.ok(decorations.every(({ x, z }) => Math.abs(x) < 20 && Math.abs(z) < 20))
})

test('vegetation sways over time and responds to wind', () => {
  // Arrange
  const calm = new RecordingContext()
  const later = new RecordingContext()
  const windy = new RecordingContext()
  const decorations = [{ x: 0, z: 0, kind: 'palm' as const, size: 1, phase: 1 }]

  // Act
  drawIslandDecorations(calm, decorations, 100, 100, 5, 800, 600, 0, { direction: 'calm', speedMS: 0 })
  drawIslandDecorations(later, decorations, 100, 100, 5, 800, 600, 500, { direction: 'calm', speedMS: 0 })
  drawIslandDecorations(windy, decorations, 100, 100, 5, 800, 600, 0, { direction: 'e', speedMS: 12 })

  // Assert
  assert.notDeepEqual(calm.rotations, later.rotations)
  assert.notDeepEqual(calm.rotations, windy.rotations)
})