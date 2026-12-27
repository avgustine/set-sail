interface ShipStage {
  minGold: number
  scale: number
  maxHealth: number
  projectileCount: number
  appearance: { kind: 'sailing'; mastPositions: readonly number[] }
}

const shipClasses = {
  sailing: {
    stages: [
      { minGold: 0, scale: 1, maxHealth: 100, projectileCount: 1, appearance: { kind: 'sailing', mastPositions: [0] } },
      { minGold: 25, scale: 1.3, maxHealth: 200, projectileCount: 2, appearance: { kind: 'sailing', mastPositions: [-0.8, 0.8] } },
      { minGold: 50, scale: 1.6, maxHealth: 300, projectileCount: 3, appearance: { kind: 'sailing', mastPositions: [-1.05, 0, 1.05] } },
    ] satisfies readonly ShipStage[],
  },
} as const

export type ShipClass = keyof typeof shipClasses
export const DEFAULT_SHIP_CLASS: ShipClass = 'sailing'

export function getShipStageByIndex(shipClass: ShipClass, index: number): ShipStage {
  const stages: readonly ShipStage[] = shipClasses[shipClass].stages
  const stage = Number.isInteger(index) && index >= 0 ? stages[index] : undefined
  if (!stage) throw new RangeError(`Unknown stage ${index} for ship class: ${shipClass}`)
  return stage
}

export function getShipStage(shipClass: ShipClass, gold: number): ShipStage {
  if (!Number.isSafeInteger(gold) || gold < 0) {
    throw new RangeError('Gold must be a non-negative safe integer')
  }
  const stage = shipClasses[shipClass].stages.findLast((candidate) => gold >= candidate.minGold)
  if (!stage) throw new Error(`No stage defined for ship class: ${shipClass}`)
  return stage
}
