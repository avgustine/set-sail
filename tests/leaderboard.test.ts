import assert from 'node:assert/strict'
import test from 'node:test'
import { rankLeaderboard } from '../src/game/ui/leaderboard.ts'

test('leaderboard sorts by gold and shows the player outside the top ten', () => {
  const bots = Array.from({ length: 12 }, (_, index) => ({ name: `Bot ${index}`, gold: index + 10 }))
  const ranked = rankLeaderboard({ name: 'Player', gold: 0 }, bots)
  assert.equal(ranked.length, 11)
  assert.deepEqual(ranked.slice(0, 10).map((entry) => entry.gold), [21, 20, 19, 18, 17, 16, 15, 14, 13, 12])
  assert.deepEqual(ranked[10], { name: 'Player', gold: 0, rank: 13, isPlayer: true })
  assert.equal(bots[0].gold, 10)
})

test('leaderboard includes the player only once when in the top ten', () => {
  const ranked = rankLeaderboard({ name: 'Player', gold: 10 }, [
    { name: 'A', gold: 15 }, { name: 'B', gold: 5 },
  ])
  assert.deepEqual(ranked.map((entry) => entry.name), ['A', 'Player', 'B'])
  assert.equal(ranked.filter((entry) => entry.isPlayer).length, 1)
  assert.equal(ranked[1].rank, 2)
})

test('online ties use session IDs consistently and distinguish duplicate names', () => {
  const first = { id: 'a', name: 'Sailor', gold: 5 }
  const second = { id: 'b', name: 'Sailor', gold: 5 }
  const leader = { id: 'c', name: 'Leader', gold: 10 }
  const fromFirst = rankLeaderboard(first, [second, leader])
  const fromSecond = rankLeaderboard(second, [leader, first])
  assert.deepEqual(fromFirst.map(({ name, gold }) => ({ name, gold })), fromSecond.map(({ name, gold }) => ({ name, gold })))
  assert.equal(fromFirst.find((entry) => entry.isPlayer)?.rank, 2)
  assert.equal(fromSecond.find((entry) => entry.isPlayer)?.rank, 3)
})

test('offline ties retain their existing player-first order', () => {
  const ranked = rankLeaderboard({ name: 'Player', gold: 5 }, [{ name: 'Bot', gold: 5 }])
  assert.deepEqual(ranked.map((entry) => entry.name), ['Player', 'Bot'])
})
