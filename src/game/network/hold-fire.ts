export interface HoldFireState {
  held: boolean
  nextShotAt: number
}

export function createHoldFire(intervalMs = 300) {
  const state: HoldFireState = { held: false, nextShotAt: 0 }

  function press(now: number): boolean {
    state.held = true
    if (now < state.nextShotAt) return false
    state.nextShotAt = now + intervalMs
    return true
  }

  function update(now: number): boolean {
    if (!state.held || now < state.nextShotAt) return false
    state.nextShotAt = now + intervalMs
    return true
  }

  function release(): void {
    state.held = false
    state.nextShotAt = 0
  }

  return { state, press, update, release }
}
