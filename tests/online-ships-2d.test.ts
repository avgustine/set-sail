import assert from 'node:assert/strict'
import test from 'node:test'
import { drawShipFire } from '../src/game/network/online-ship-fire-2d.ts'
import { createOnlineShotTracker, drawOnlineShip2D, getSailTrim } from '../src/game/network/online-ships-2d.ts'
import type { OceanPlayer } from '../src/game/network/ocean.ts'

type ShipContext = Parameters<typeof drawOnlineShip2D>[0]

class RecordingContext implements ShipContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  lineJoin: CanvasRenderingContext2D['lineJoin'] = 'miter'
  globalAlpha = 1
  textAlign: CanvasRenderingContext2D['textAlign'] = 'start'
  font = ''
  ellipses = 0
  arcs = 0
  readonly fills: CanvasRenderingContext2D['fillStyle'][] = []
  readonly fillAlphas: number[] = []
  readonly strokes: CanvasRenderingContext2D['strokeStyle'][] = []
  readonly linePoints: Array<[number, number]> = []
  readonly translations: Array<[number, number]> = []
  readonly rotations: number[] = []
  readonly paths: Array<Array<[string, ...number[]]>> = []

  private readonly alphaStack: number[] = []

  save(): void { this.alphaStack.push(this.globalAlpha) }
  restore(): void { this.globalAlpha = this.alphaStack.pop() ?? 1 }
  translate(x: number, y: number): void { this.translations.push([x, y]) }
  rotate(angle: number): void { this.rotations.push(angle) }
  scale(_x: number, _y: number): void {}
  beginPath(): void { this.paths.push([]) }
  moveTo(x: number, y: number): void { this.linePoints.push([x, y]); this.paths.at(-1)?.push(['moveTo', x, y]) }
  lineTo(x: number, y: number): void { this.linePoints.push([x, y]); this.paths.at(-1)?.push(['lineTo', x, y]) }
  quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void {
    this.linePoints.push([cpx, cpy], [x, y])
    this.paths.at(-1)?.push(['quadraticCurveTo', cpx, cpy, x, y])
  }
  closePath(): void { this.paths.at(-1)?.push(['closePath']) }
  ellipse(
    _x: number,
    _y: number,
    _radiusX: number,
    _radiusY: number,
    _rotation: number,
    _startAngle: number,
    _endAngle: number,
    _counterclockwise?: boolean,
  ): void {
    this.ellipses++
  }
  arc(
    _x: number,
    _y: number,
    _radius: number,
    _startAngle: number,
    _endAngle: number,
    _counterclockwise?: boolean,
  ): void {
    this.arcs++
  }
  fill(): void { this.fills.push(this.fillStyle); this.fillAlphas.push(this.globalAlpha) }
  stroke(): void { this.strokes.push(this.strokeStyle) }
  fillRect(_x: number, _y: number, _width: number, _height: number): void {}
  strokeRect(_x: number, _y: number, _width: number, _height: number): void {}
  fillText(_text: string, _x: number, _y: number, _maxWidth?: number): void {}
  setLineDash(_segments: number[]): void {}
}

function createShip(stage: number, frozen = false): OceanPlayer {
  return {
    name: 'Sailor',
    x: 0,
    z: 0,
    angle: 0,
    gold: stage * 25,
    health: 100,
    burning: false,
    frozen,
    maxHealth: 100,
    stage,
    scale: [1, 1.3, 1.6][stage] ?? 1,
    weaponId: 'cannon',
  }
}

test('2D ship stages render the configured number of masts and cannons', () => {
  for (const [stage, expectedDetails] of [[0, 2], [1, 4], [2, 6]] as const) {
    const context = new RecordingContext()
    drawOnlineShip2D(context, 'player', createShip(stage), { x: 0, z: 0, angle: 0 },
      { x: 0, z: 0, angle: 0 }, 10, 800, 600, true, undefined, 0)
    assert.equal(context.ellipses, expectedDetails)
  }
})

test('ship shadow follows world light independently of heading and matches the hull', () => {
  for (const [scale, pixelsPerUnit] of [[1, 8], [1.3, 16]] as const) {
    let referenceOffset: [number, number] | undefined
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
      const context = new RecordingContext()
      drawOnlineShip2D(
        context, 'player', { ...createShip(0), scale }, { x: 8, z: -6, angle },
        { x: 3, z: 2 }, pixelsPerUnit, 800, 600, true, undefined, 0,
      )
      const [shadowX, shadowY] = context.translations[0]!
      const [hullX, hullY] = context.translations[1]!
      const offset: [number, number] = [shadowX - hullX, shadowY - hullY]
      assert.equal(hullX, 400 + 5 * pixelsPerUnit)
      assert.equal(hullY, 300 - 8 * pixelsPerUnit)
      assert.ok(offset[0] > 0 && offset[1] > 0)
      assert.ok(Math.abs(offset[0] - offset[1]) < 1e-10)
      const relativeDistance = Math.hypot(...offset) / (pixelsPerUnit * scale)
      assert.ok(relativeDistance >= 0.5 && relativeDistance <= 0.7)
      if (referenceOffset) assert.deepEqual(offset, referenceOffset)
      referenceOffset = offset
      assert.equal(context.rotations[0], -angle)
      assert.equal(context.rotations[1], -angle)
      assert.deepEqual(context.paths[0], context.paths[1])
    }
  }
})

test('ship shadow is visibly darker than open water', () => {
  const context = new RecordingContext()
  drawOnlineShip2D(
    context, 'player', createShip(0), { x: 0, z: 0, angle: 0 },
    { x: 0, z: 0 }, 10, 800, 600, true, undefined, 0,
  )
  const color = /^rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)$/.exec(String(context.fills[0]))
  assert.ok(color)
  const [red, green, blue, alpha] = color.slice(1).map(Number)
  const contrast = Math.max(
    (22 - red!) * alpha!,
    (77 - green!) * alpha!,
    (96 - blue!) * alpha!,
  )
  assert.ok(contrast >= 22)
})

test('ship opacity applies equally to shadow and hull', () => {
  const context = new RecordingContext()
  drawOnlineShip2D(
    context, 'player', createShip(0), { x: 0, z: 0, angle: 0 },
    { x: 0, z: 0 }, 10, 800, 600, true, undefined, 0, undefined, 0.4,
  )
  assert.deepEqual(context.fillAlphas.slice(0, 2), [0.4, 0.4])
  assert.equal(context.globalAlpha, 1)
})

test('new server projectiles trigger one shot animation per owner without replaying initial shots', () => {
  const shots = createOnlineShotTracker()
  const first = new Map([['old', { ownerId: 'player', weaponId: 'cannon', x: 0, z: 0, angle: 0 }]])
  shots.update(first, 0)
  assert.equal(shots.shotAt('player'), undefined)

  const salvo = new Map([
    ...first,
    ['new-1', { ownerId: 'player', weaponId: 'cannon', x: 0, z: 0, angle: 0 }],
    ['new-2', { ownerId: 'player', weaponId: 'cannon', x: 0, z: 0, angle: 0 }],
  ])
  shots.update(salvo, 100)
  assert.equal(shots.shotAt('player'), 100)
  shots.update(salvo, 400)
  assert.equal(shots.shotAt('player'), 100)
  shots.update(first, 800)
  assert.equal(shots.shotAt('player'), undefined)
})

test('2D cannons flash and smoke after firing', () => {
  const context = new RecordingContext()
  const ship = createShip(0)
  const render = { x: 0, z: 0, angle: 0 }
  const camera = { x: 0, z: 0, angle: 0 }
  drawOnlineShip2D(context, 'player', ship, render, camera, 10, 800, 600, true, 100, 120)
  assert.equal(context.ellipses, 3)

  context.ellipses = 0
  drawOnlineShip2D(context, 'player', ship, render, camera, 10, 800, 600, true, 100, 500)
  assert.equal(context.ellipses, 5)
})

test('frozen 2D ships add an animated ice ring around the staged model', () => {
  const context = new RecordingContext()
  drawOnlineShip2D(context, 'player', createShip(0, true), { x: 0, z: 0, angle: 0 },
    { x: 0, z: 0, angle: 0 }, 10, 800, 600, true, undefined, 400)
  assert.equal(context.ellipses, 3)
})

test('burning 2D ships draw animated fire and smoke only while burning', () => {
  // Arrange
  const render = { x: 0, z: 0, angle: 0 }
  const camera = { x: 0, z: 0, angle: 0 }
  const contexts = [0, 1, 2].map(() => ({ normal: new RecordingContext(), burning: new RecordingContext() }))

  // Act
  for (const [stage, { normal, burning }] of contexts.entries()) {
    drawOnlineShip2D(normal, 'player', createShip(stage), render, camera, 10, 800, 600, true, undefined, 0)
    drawOnlineShip2D(
      burning, 'player', { ...createShip(stage), burning: true }, render, camera, 10, 800, 600,
      true, undefined, 0,
    )
  }

  // Assert
  for (const { normal, burning } of contexts) {
    assert.ok(burning.ellipses > normal.ellipses)
    assert.ok(burning.fills.includes('#f05a24'))
    assert.ok(burning.fills.includes('#66706d'))
    assert.ok(!burning.strokes.includes('#ff873b'))
    assert.ok(!normal.fills.includes('#f05a24'))
    assert.ok(!normal.strokes.includes('#ff873b'))
  }
})

test('ship fire tongues flicker and lean with wind without drawing a perimeter ring', () => {
  // Arrange
  const early = new RecordingContext()
  const later = new RecordingContext()

  // Act
  drawShipFire(early, 'burning-ship', 2, 0, 0, 0, 10)
  drawShipFire(later, 'burning-ship', 2, 230, 0.7, -0.2, 10)

  // Assert
  assert.ok(early.fills.includes('#ffe18a'))
  assert.ok(!early.strokes.includes('#ff873b'))
  assert.notDeepEqual(early.linePoints, later.linePoints)
})

test('sails trim to wind direction and billow more in stronger crosswinds', () => {
  const calmWind = { direction: 'calm', speedMS: 0 }
  const crosswindWind = { direction: 'e', speedMS: 12 }
  const calm = getSailTrim(0, calmWind)
  const crosswind = getSailTrim(0, crosswindWind)
  const opposite = getSailTrim(0, { direction: 'w', speedMS: 12 })
  assert.ok(crosswind.spread > calm.spread)
  assert.notEqual(crosswind.side, opposite.side)

  const calmContext = new RecordingContext()
  const windyContext = new RecordingContext()
  const ship = createShip(0)
  const render = { x: 0, z: 0, angle: 0 }
  const camera = { x: 0, z: 0, angle: 0 }
  drawOnlineShip2D(calmContext, 'player', ship, render, camera, 10, 800, 600, true, undefined, 0, calmWind)
  drawOnlineShip2D(
    windyContext, 'player', ship, render, camera, 10, 800, 600, true, undefined, 0, crosswindWind,
  )
  assert.notDeepEqual(windyContext.linePoints, calmContext.linePoints)
})
