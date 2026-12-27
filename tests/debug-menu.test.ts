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
  const hurricane = menu.children.find((child) => child.textContent === 'Spawn hurricane at my ship')
  const feedback = menu.children.at(-1)!
  assert.ok(hurricane)
  feedback.textContent = 'Old error'
  hurricane.click()
  assert.equal(feedback.textContent, '')
  assert.deepEqual(actions, [['debug_hurricane']])
  assert.equal(menu.hidden, true)
  ;(debug.coordinates as unknown as Element).click()
  assert.equal(menu.hidden, false)
})
