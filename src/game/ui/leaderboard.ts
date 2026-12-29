import { en } from '../../assets/strings/en.ts'

interface Participant {
  name: string
  gold: number
  id?: string
}

export function rankLeaderboard(player: Participant, others: readonly Participant[]) {
  const entries = [
    { name: player.name, gold: player.gold, id: player.id, isPlayer: true },
    ...others.map((other) => ({ name: other.name, gold: other.gold, id: other.id, isPlayer: false })),
  ]
  const allHaveIds = entries.every((entry) => entry.id !== undefined)
  entries.sort((a, b) => {
    const difference = b.gold - a.gold
    if (difference !== 0 || !allHaveIds || a.id === undefined || b.id === undefined || a.id === b.id) {
      return difference
    }
    return a.id < b.id ? -1 : 1
  })
  const ranked = entries.map((entry, index) => ({
    name: entry.name, gold: entry.gold, isPlayer: entry.isPlayer, rank: index + 1,
  }))
  const top = ranked.slice(0, 10)
  const playerEntry = ranked.find((entry) => entry.isPlayer)
  if (playerEntry && playerEntry.rank > 10) top.push(playerEntry)
  return top
}

export function createLeaderboard(
  container: HTMLElement, nickname: string, player: { gold: number }, playerId?: string,
) {
  const panel = document.createElement('section')
  panel.className = 'leaderboard'
  panel.setAttribute('aria-label', en.leaderboard)
  const title = document.createElement('h2')
  title.textContent = `${en.onlinePlayers}: 1`
  const list = document.createElement('ol')
  panel.append(title, list)
  container.append(panel)
  let previous = ''

  function update(others: readonly Participant[]): void {
    title.textContent = `${en.onlinePlayers}: ${others.length + 1}`
    const entries = rankLeaderboard({ name: nickname, gold: player.gold, id: playerId }, others)
    const snapshot = JSON.stringify(entries)
    if (snapshot === previous) return
    previous = snapshot
    const rows = entries.map((entry) => {
      const row = document.createElement('li')
      if (entry.isPlayer) row.className = 'leaderboard-player'
      const name = document.createElement('span')
      name.className = 'leaderboard-name'
      name.textContent = `${entry.rank}. ${entry.name}`
      const gold = document.createElement('span')
      gold.textContent = String(entry.gold)
      row.append(name, gold)
      return row
    })
    list.replaceChildren(...rows)
  }

  return { panel, update }
}
