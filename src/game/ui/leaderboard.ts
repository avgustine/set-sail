import { en } from '../../assets/strings/en.ts'
import type { ShipState } from '../simulation.ts'

interface Participant {
  name: string
  gold: number
}

export function rankLeaderboard(player: Participant, bots: readonly Participant[]) {
  const entries = [
    { ...player, isPlayer: true },
    ...bots.map((bot) => ({ name: bot.name, gold: bot.gold, isPlayer: false })),
  ]
  entries.sort((a, b) => b.gold - a.gold)
  const ranked = entries.map((entry, index) => ({ ...entry, rank: index + 1 }))
  const top = ranked.slice(0, 10)
  const playerEntry = ranked.find((entry) => entry.isPlayer)
  if (playerEntry && playerEntry.rank > 10) top.push(playerEntry)
  return top
}

export function createLeaderboard(container: HTMLElement, nickname: string, player: ShipState) {
  const panel = document.createElement('section')
  panel.className = 'leaderboard'
  panel.setAttribute('aria-label', en.leaderboard)
  const title = document.createElement('h2')
  title.textContent = en.leaderboard
  const list = document.createElement('ol')
  panel.append(title, list)
  container.append(panel)
  let previous = ''

  function update(bots: readonly Participant[]): void {
    const entries = rankLeaderboard({ name: nickname, gold: player.gold }, bots)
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

  return { update }
}
