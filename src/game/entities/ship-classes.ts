interface ShipStage {
  scale: number
  appearance: {
    kind: 'sailing'
    mastPositions: readonly number[]
    cannonPositions: readonly { x: number; z: number }[]
  }
}

const shipClasses = {
  sailing: {
    stages: [
      { scale: 1, appearance: { kind: 'sailing', mastPositions: [0], cannonPositions: [{ x: 0, z: -1.3 }] } },
      { scale: 1.3, appearance: {
        kind: 'sailing', mastPositions: [-0.8, 0.8],
        cannonPositions: [{ x: -0.23, z: -1.3 }, { x: 0.23, z: -1.3 }],
      } },
      { scale: 1.6, appearance: {
        kind: 'sailing', mastPositions: [-1.05, 0, 1.05],
        cannonPositions: [{ x: -0.32, z: -1.4 }, { x: 0, z: -1.4 }, { x: 0.32, z: -1.4 }],
      } },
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
