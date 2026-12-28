import assert from 'node:assert/strict'
import test from 'node:test'
import { createDebugMenu } from '../src/game/ui/debug-menu.ts'

test('hurricane debug action clears feedback and sends the existing debug message', (t) => {
  class Element {
    type = ''
    className = ''
    id = ''
    hidden = false
    textContent = ''
    children: Element[] = []
    listeners = new Map<string, () => void>()
    setAttribute() {}
    append(...children: Element[]) { this.children.push(...children) }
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
  const actions: unknown[][] = []
  const debug = createDebugMenu(container as unknown as HTMLElement, (...args) => actions.push(args))
  const menu = container.children[0]
  const events = menu.children.find((child) => child.children.some((item) => item.textContent === 'Events'))!
  const hurricane = events.children.find((child) => child.textContent === 'Spawn hurricane at my ship')
  const iceberg = events.children.find((child) => child.textContent === 'Spawn iceberg near my ship')
  const wind = menu.children.find((child) => child.children.some((item) => item.textContent === 'Wind'))!
  const calm = wind.children.find((child) => child.textContent === 'Calm')
  const maxWind = wind.children.find((child) => child.textContent === 'Max random')
  const feedback = menu.children.at(-1)!
  assert.ok(hurricane && iceberg)
  assert.ok(calm && maxWind)
  feedback.textContent = 'Old error'
  hurricane.click()
  iceberg.click()
  calm.click()
  maxWind.click()
  assert.equal(feedback.textContent, '')
  assert.deepEqual(actions, [
    ['debug_hurricane'], ['debug_iceberg'], ['debug_wind', { mode: 'calm' }], ['debug_wind', { mode: 'max' }],
  ])
  t.mock.method(console, 'error', () => {})
  debug.showError('iceberg_no_space')
  assert.equal(feedback.textContent, 'Could not find a safe place for an iceberg.')
  assert.equal(menu.hidden, true)
  ;(debug.coordinates as unknown as Element).click()
  assert.equal(menu.hidden, false)
})
