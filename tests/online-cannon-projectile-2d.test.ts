import assert from 'node:assert/strict'
import test from 'node:test'
import { drawCannonProjectile, projectileAlliance } from '../src/game/network/online-cannon-projectile-2d.ts'

type ProjectileContext = Parameters<typeof drawCannonProjectile>[0]

class RecordingContext implements ProjectileContext {
  fillStyle: CanvasRenderingContext2D['fillStyle'] = ''
  strokeStyle: CanvasRenderingContext2D['strokeStyle'] = ''
  lineWidth = 1
  globalAlpha = 1
  ellipses = 0
  readonly ellipsePositions: number[][] = []
  readonly strokes: string[] = []
  private readonly alphaStack: number[] = []

  save(): void { this.alphaStack.push(this.globalAlpha) }
  restore(): void { this.globalAlpha = this.alphaStack.pop() ?? 1 }
  translate(_x: number, _y: number): void {}
  rotate(_angle: number): void {}
  beginPath(): void {}
  moveTo(_x: number, _y: number): void {}
  lineTo(_x: number, _y: number): void {}
  quadraticCurveTo(_cpx: number, _cpy: number, _x: number, _y: number): void {}
  closePath(): void {}
  ellipse(x: number, y: number, rx: number, ry: number, _rotation: number, _start: number, _end: number): void {
    this.ellipses++
    this.ellipsePositions.push([x, y, rx, ry])
  }
  fill(): void {}
  stroke(): void { this.strokes.push(String(this.strokeStyle)) }
}

const player = (fleetId: string) => ({
  name: 'Ship', x: 0, z: 0, angle: 0, gold: 0, health: 100, burning: false, frozen: false,
  maxHealth: 100, stage: 0, scale: 1, weaponId: 'cannon', fleetId, minionLevel: 0,
})

test('projectiles use green for own fleet and red for enemies', () => {
  // Arrange
  const players = new Map([
    ['mine', player('fleet-mine')],
    ['ally', player('fleet-mine')],
    ['enemy', player('fleet-enemy')],
  ])

  // Act
  const own = projectileAlliance({ ownerId: 'mine', weaponId: 'cannon', x: 0, z: 0, angle: 0 }, players, 'mine')
  const ally = projectileAlliance({ ownerId: 'ally', weaponId: 'cannon', x: 0, z: 0, angle: 0 }, players, 'mine')
  const hostile = projectileAlliance({ ownerId: 'enemy', weaponId: 'cannon', x: 0, z: 0, angle: 0 }, players, 'mine')

  // Assert
  assert.equal(own, 'friendly')
  assert.equal(ally, 'friendly')
  assert.equal(hostile, 'enemy')
})

test('cannon projectile has metal core, outline and multiple smoke positions', () => {
  // Arrange
  const context = new RecordingContext()

  // Act
  drawCannonProjectile(context, { x: 0, z: 0, angle: 0 }, 'friendly', 10, 100)

  // Assert
  assert.equal(context.ellipses, 9)
  assert.equal(context.globalAlpha, 1)
  assert.ok(context.ellipsePositions.slice(0, 6).every(([, y]) => y >= 0))
  assert.deepEqual(context.strokes, ['#66e09a'])
})
