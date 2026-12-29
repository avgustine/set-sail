export interface FleetPanelMinion {
  id: string
  name: string
    level: number
  health: number
  maxHealth: number
}

export interface FleetPanelStrings {
  fleet: string
  hire: string
  hireUnavailable: string
  fleetFull: string
  stageRequired: string
  insufficientGold: string
  noSpace: string
    goldUnitShort: string
    upgrade: string
    upgradeUnavailable: string
    fleetIncomplete: string
    insufficientDiamonds: string
    minionsMaxLevel: string
    level: string
    diamondUnitShort: string
}

export function createFleetHireButton(
  container: HTMLElement,
    strings: Pick<FleetPanelStrings,
        'hire' | 'hireUnavailable' | 'fleetFull' | 'stageRequired' | 'insufficientGold' | 'noSpace' | 'goldUnitShort'>,
  onHire: () => void,
) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'fleet-hire-button'
  button.hidden = true
  button.addEventListener('click', onHire)
  container.append(button)

  function update(price: number, maxMinions: number, minionCount: number, visible: boolean, allowed: boolean) {
    button.hidden = !visible
    button.disabled = !allowed || minionCount >= maxMinions
      button.textContent = `1: ${strings.hire} - ${price}${strings.goldUnitShort}`
  }

  function showError(reason: string): void {
    button.dataset.error = reason === 'fleet_full' ? strings.fleetFull
      : reason === 'stage_required' ? strings.stageRequired
      : reason === 'insufficient_gold' ? strings.insufficientGold
      : reason === 'no_space' ? strings.noSpace
      : strings.hireUnavailable
  }

  function clearError(): void {
    delete button.dataset.error
  }

  return { button, update, showError, clearError }
}

export function createFleetUpgradeButton(
    container: HTMLElement,
    strings: Pick<FleetPanelStrings,
        'upgrade' | 'upgradeUnavailable' | 'fleetIncomplete' | 'insufficientDiamonds' | 'minionsMaxLevel' |
        'diamondUnitShort'>,
    onUpgrade: () => void,
) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'fleet-upgrade-button'
    button.hidden = true
    button.addEventListener('click', onUpgrade)
    container.append(button)

    function update(price: number, visible: boolean, allowed: boolean) {
        button.hidden = !visible
        button.disabled = !allowed
        button.textContent = `2: ${strings.upgrade} - ${price}${strings.diamondUnitShort}`
    }

    function showError(reason: string): void {
        button.dataset.error = reason === 'fleet_incomplete' ? strings.fleetIncomplete
            : reason === 'insufficient_diamonds' ? strings.insufficientDiamonds
                : reason === 'max_level' ? strings.minionsMaxLevel
                    : strings.upgradeUnavailable
    }

    function clearError(): void {
        delete button.dataset.error
    }

    return { button, update, showError, clearError }
}

export function createFleetPanel(
  container: HTMLElement,
    strings: Pick<FleetPanelStrings, 'fleet' | 'level'>,
) {
  const panel = document.createElement('section')
  panel.className = 'fleet-panel'
  panel.setAttribute('aria-label', strings.fleet)

  const header = document.createElement('div')
  header.className = 'fleet-header'
  const title = document.createElement('h2')
  title.textContent = strings.fleet
  const count = document.createElement('span')
  count.className = 'fleet-count'
  count.textContent = '0 / 5'
  header.append(title, count)

  const list = document.createElement('ul')
  list.className = 'fleet-list'
  panel.append(header, list)
  panel.hidden = true
  container.append(panel)

  function update(minions: readonly FleetPanelMinion[], maxMinions: number) {
    count.textContent = `${minions.length} / ${maxMinions}`

    const rows = minions.map((minion) => {
      const row = document.createElement('li')
      row.className = 'fleet-minion'
      const name = document.createElement('span')
      name.className = 'fleet-minion-name'
        name.textContent = `${minion.name} · ${strings.level}${minion.level}`
      const health = document.createElement('span')
      health.className = 'fleet-minion-health'
      health.setAttribute('role', 'progressbar')
      const maxHealth = Math.max(1, minion.maxHealth)
      const healthRatio = Math.max(0, Math.min(1, minion.health / maxHealth))
      health.setAttribute('aria-label', `${name.textContent}: ${minion.health} / ${minion.maxHealth} health`)
      health.setAttribute('aria-valuemin', '0')
      health.setAttribute('aria-valuemax', String(maxHealth))
      health.setAttribute('aria-valuenow', String(minion.health))
      const healthFill = document.createElement('span')
      healthFill.className = 'fleet-minion-health-fill'
      healthFill.style.width = `${healthRatio * 100}%`
      healthFill.style.background = healthRatio > 0.5
        ? '#55c47a'
        : healthRatio > 0.25
          ? '#dfad45'
          : '#d95d4a'
      health.append(healthFill)
      row.append(name, health)
      return row
    })
    list.replaceChildren(...rows)
  }

  return { panel, update }
}
