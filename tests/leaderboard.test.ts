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
