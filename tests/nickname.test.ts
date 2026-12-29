import assert from 'node:assert/strict'
import test from 'node:test'
import { createRandomNickname } from '../src/game/nickname.ts'

test('generated nickname follows pirate-name format and stays within server limit', () => {
  // Arrange
  const random = () => 0

  // Act
  const nickname = createRandomNickname(random)

  // Assert
  assert.match(nickname, /^(?:One-Legged|Red|Black|Stormy|Silver|Fearless|Sly|Salty|Crooked|Daring) [A-Za-z]+#[A-Z0-9]{4}$/)
  assert.equal(nickname, 'One-Legged Willy#AAAA')
  assert.ok(nickname.length <= 24)
})

test('generated nickname can vary with a different random source', () => {
  // Arrange
  const values = [0.99, 0.99, 0.99, 0.99, 0.99]
  const random = () => values.shift() ?? 0.99

  // Act
  const nickname = createRandomNickname(random)

  // Assert
  assert.match(nickname, /#[A-Z0-9]{4}$/)
  assert.ok(nickname.length <= 24)
})
