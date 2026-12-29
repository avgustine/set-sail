import { en } from '../../assets/strings/en.ts'

type DebugDirection = 'north' | 'south' | 'east' | 'west'
type DebugAction =
  | 'debug_lightning' | 'debug_hurricane' | 'debug_iceberg' | 'debug_gold' | 'debug_full_fleet'
  | 'debug_full_upgraded_fleet' | 'debug_teleport' | 'debug_wind'
type DebugPayload = { direction: DebugDirection } | { mode: 'calm' | 'max' }

export function createDebugMenu(
  container: HTMLElement,
  onAction: (action: DebugAction, payload?: DebugPayload) => void,
) {
  const coordinates = document.createElement('button')
  coordinates.type = 'button'
  coordinates.className = 'coordinates coordinates-debug'
  coordinates.setAttribute('aria-expanded', 'false')
  coordinates.setAttribute('aria-controls', 'debug-menu')

  const menu = document.createElement('section')
  menu.id = 'debug-menu'
  menu.className = 'debug-menu'
  menu.setAttribute('aria-label', en.debugMenu)
  menu.hidden = true
  const title = document.createElement('h2')
  title.textContent = en.debugMenu
  const lightning = document.createElement('button')
  lightning.type = 'button'
  lightning.textContent = en.debugLightning
  const hurricane = document.createElement('button')
  hurricane.type = 'button'
  hurricane.textContent = en.debugHurricane
  const iceberg = document.createElement('button')
  iceberg.type = 'button'
  iceberg.textContent = en.debugIceberg
  const events = document.createElement('details')
  const eventsTitle = document.createElement('summary')
  eventsTitle.textContent = en.debugEvents
  events.append(eventsTitle, lightning, hurricane, iceberg)
  const gold = document.createElement('button')
  gold.type = 'button'
  gold.textContent = en.debugGold
  const fullFleet = document.createElement('button')
  fullFleet.type = 'button'
  fullFleet.textContent = en.debugFullFleet
  const fullUpgradedFleet = document.createElement('button')
  fullUpgradedFleet.type = 'button'
  fullUpgradedFleet.textContent = en.debugFullUpgradedFleet
  const fleet = document.createElement('details')
  const fleetTitle = document.createElement('summary')
  fleetTitle.textContent = en.debugFleet
  fleet.append(fleetTitle, fullFleet, fullUpgradedFleet)
  const teleport = document.createElement('details')
  const teleportTitle = document.createElement('summary')
  teleportTitle.textContent = en.debugTeleport
  teleport.append(teleportTitle)
  for (const [direction, label] of [
    ['north', en.debugNorthBorder], ['south', en.debugSouthBorder],
    ['east', en.debugEastBorder], ['west', en.debugWestBorder],
  ] as const) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.addEventListener('click', () => {
      feedback.textContent = ''
      onAction('debug_teleport', { direction })
    })
    teleport.append(button)
  }
  const wind = document.createElement('details')
  const windTitle = document.createElement('summary')
  windTitle.textContent = en.debugWind
  wind.append(windTitle)
  for (const [mode, label] of [
    ['calm', en.debugWindCalm], ['max', en.debugWindMaxRandom],
  ] as const) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = label
    button.addEventListener('click', () => {
      feedback.textContent = ''
      onAction('debug_wind', { mode })
    })
    wind.append(button)
  }
  const feedback = document.createElement('p')
  feedback.setAttribute('role', 'status')
  menu.append(title, gold, events, fleet, teleport, wind, feedback)
  container.append(menu)

  coordinates.addEventListener('click', () => {
    menu.hidden = !menu.hidden
    coordinates.setAttribute('aria-expanded', String(!menu.hidden))
  })
  lightning.addEventListener('click', () => {
    feedback.textContent = ''
    onAction('debug_lightning')
  })
  hurricane.addEventListener('click', () => {
    feedback.textContent = ''
    onAction('debug_hurricane')
  })
  iceberg.addEventListener('click', () => {
    feedback.textContent = ''
    onAction('debug_iceberg')
  })
  fullFleet.addEventListener('click', () => {
    feedback.textContent = ''
    onAction('debug_full_fleet')
  })
  fullUpgradedFleet.addEventListener('click', () => {
    feedback.textContent = ''
    onAction('debug_full_upgraded_fleet')
  })
  gold.addEventListener('click', () => {
    feedback.textContent = ''
    onAction('debug_gold')
  })

  function showError(reason: string): void {
    console.error('Debug action rejected:', reason)
    feedback.textContent = reason === 'disabled' ? en.debugDisabled
      : reason === 'no_ship' ? en.debugNoShip
        : reason === 'no_space' ? en.debugNoSpace
          : reason === 'iceberg_no_space' ? en.debugIcebergNoSpace
          : reason === 'gold_limit' ? en.debugGoldLimit : en.debugFailed
  }

  return { coordinates, showError }
}
