import assert from 'node:assert/strict'
import test from 'node:test'
import { createProjectileInterpolator } from '../src/game/network/online-projectile-interpolation.ts'

const projectile = (x: number, z = 0, angle = 0) => ({
  ownerId: 'player', weaponId: 'cannon', x, z, angle,
})

test('projectiles interpolate between server snapshots instead of teleporting', () => {
  // Arrange
  const interpolator = createProjectileInterpolator()
  const initial = new Map([['one', projectile(0)]])

  // Act
  const first = interpolator.update(initial, 1 / 60)
  const firstX = first.get('one')?.x
  const moved = interpolator.update(new Map([['one', projectile(10, 0, Math.PI / 2)]]), 1 / 60)

  // Assert
  assert.equal(firstX, 0)
  assert.ok(moved.get('one')!.x > 0 && moved.get('one')!.x < 10)
  assert.equal(moved.get('one')?.angle, Math.PI / 2)
})

test('removed projectiles are immediately removed from interpolation state', () => {
  // Arrange
  const interpolator = createProjectileInterpolator()
  interpolator.update(new Map([['one', projectile(0)]]), 1 / 60)

  // Act
  const remaining = interpolator.update(new Map(), 1 / 60)

  // Assert
  assert.equal(remaining.size, 0)
})
