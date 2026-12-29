import assert from 'node:assert/strict'
import test from 'node:test'
import { createFleetHireButton, createFleetPanel, createFleetUpgradeButton } from '../src/game/ui/fleet-panel.ts'

const strings = {
  fleet: 'Fleet', hire: 'Hire ship', hireUnavailable: 'Unavailable', fleetFull: 'Fleet is full',
  stageRequired: 'Reach final stage', insufficientGold: 'Not enough gold', noSpace: 'No free space nearby',
    goldUnitShort: 'g',
}

test('fleet panel shows server count, health and hire state', (t) => {
  // Arrange
  class Element {
    className = ''
    hidden = false
    disabled = false
    textContent = ''
    dataset: Record<string, string> = {}
    children: Element[] = []
    style: Record<string, string> = {}
    listeners = new Map<string, () => void>()
    attributes: Record<string, string> = {}
    setAttribute(name: string, value: string) { this.attributes[name] = value }
    append(...children: Element[]) { this.children.push(...children) }
    replaceChildren(...children: Element[]) { this.children = [...children] }
    addEventListener(event: string, listener: () => void) { this.listeners.set(event, listener) }
    click() { this.listeners.get('click')?.() }
  }
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => new Element() } })
  t.after(() => {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else Reflect.deleteProperty(globalThis, 'document')
  })
  const container = new Element()
  let hires = 0

  // Act
    const fleet = createFleetPanel(container as unknown as HTMLElement, { fleet: strings.fleet, level: 'lvl' })
  const hire = createFleetHireButton(container as unknown as HTMLElement, strings, () => { hires++ })
  fleet.panel.hidden = false
  fleet.update([
      { id: 'one', name: 'Red Beard', level: 2, health: 75, maxHealth: 100 },
      { id: 'two', name: 'Sly Willy', level: 1, health: 100, maxHealth: 100 },
  ], 5)
  hire.update(50, 5, 2, true, true)

  // Assert
  const count = fleet.panel.children.find((child) => child.className === 'fleet-header')?.children
    .find((child) => child.className === 'fleet-count')
  assert.equal(count?.textContent, '2 / 5')
    assert.equal(fleet.panel.children.find((child) => child.className === 'fleet-list')?.children[0]?.children[0]?.textContent,
        'Red Beard · lvl2')
    assert.equal(hire.button.textContent, '1: Hire ship - 50g')
  assert.equal(hire.button.disabled, false)
  hire.update(50, 5, 2, true, false)
  assert.equal(hire.button.hidden, false)
  assert.equal(hire.button.disabled, true)
  hire.update(50, 5, 2, false, true)
  assert.equal(hire.button.hidden, true)
  hire.update(50, 5, 2, true, true)
  hire.button.click()
  assert.equal(hires, 1)
  hire.showError('insufficient_gold')
  assert.equal(hire.button.dataset.error, 'Not enough gold')
  hire.clearError()
  assert.equal(hire.button.dataset.error, undefined)
  const list = fleet.panel.children.find((child) => child.className === 'fleet-list')
  assert.equal(list?.children.length, 2)
  const healthBars = list?.children.map((row) => row.children.find((child) => child.className === 'fleet-minion-health'))
  assert.equal(healthBars?.length, 2)
  assert.equal(healthBars?.[0]?.attributes.role, 'progressbar')
  assert.equal(healthBars?.[0]?.attributes['aria-valuenow'], '75')
  assert.equal(healthBars?.[0]?.attributes['aria-valuemax'], '100')
  assert.equal(list?.children[0]?.children.length, 2)
  assert.equal(list?.children[0]?.children[1]?.children[0]?.style.width, '75%')
})

test('upgrade button shows diamond cost, reflects eligibility and sends its action', (t) => {
    // Arrange
    class Element {
        className = ''
        hidden = false
        disabled = false
        textContent = ''
        dataset: Record<string, string> = {}
        children: Element[] = []
        listeners = new Map<string, () => void>()
        addEventListener(event: string, listener: () => void) { this.listeners.set(event, listener) }
        append(...children: Element[]) { this.children.push(...children) }
        click() { this.listeners.get('click')?.() }
    }
    const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => new Element() } })
    t.after(() => {
        if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
        else Reflect.deleteProperty(globalThis, 'document')
    })
    const container = new Element()
    let upgrades = 0
    const upgrade = createFleetUpgradeButton(container as unknown as HTMLElement, {
        upgrade: 'Upgrade fleet', upgradeUnavailable: 'Unavailable', fleetIncomplete: 'Fleet is not full',
        insufficientDiamonds: 'Not enough diamonds', minionsMaxLevel: 'Fleet is fully upgraded', diamondUnitShort: 'd',
    }, () => { upgrades++ })

    // Act
    upgrade.update(5, false, false)
    const hiddenBeforeFullFleet = upgrade.button.hidden
    upgrade.update(5, true, false)
    const disabledWithoutDiamonds = upgrade.button.disabled
    upgrade.update(5, true, true)
    upgrade.button.click()
    upgrade.showError('insufficient_diamonds')
    const error = upgrade.button.dataset.error

    // Assert
    assert.equal(hiddenBeforeFullFleet, true)
    assert.equal(upgrade.button.textContent, '2: Upgrade fleet - 5d')
    assert.equal(disabledWithoutDiamonds, true)
    assert.equal(upgrades, 1)
    assert.equal(error, 'Not enough diamonds')
})
