import assert from 'node:assert/strict'
import test from 'node:test'
import { createHoldFire } from '../src/game/network/hold-fire.ts'

test('holding fire starts immediately and fires again only after the interval', () => {
  // Arrange
  const holdFire = createHoldFire(300)

  // Act
  const initial = holdFire.press(1000)
  const tooSoon = holdFire.update(1299)
  const ready = holdFire.update(1300)

  // Assert
  assert.equal(initial, true)
  assert.equal(tooSoon, false)
  assert.equal(ready, true)
  assert.equal(holdFire.state.nextShotAt, 1600)
})

test('release stops held fire and resets the cooldown', () => {
  // Arrange
  const holdFire = createHoldFire(300)

  // Act
  holdFire.press(1000)
  holdFire.release()

  // Assert
  assert.equal(holdFire.state.held, false)
  assert.equal(holdFire.state.nextShotAt, 0)
  assert.equal(holdFire.update(1300), false)
})
