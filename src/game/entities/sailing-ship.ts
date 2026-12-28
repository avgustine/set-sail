import * as THREE from 'three'
import { createShotEffectFactory } from './shot-effect.ts'

export function createSailingShipFactory() {
  const createShotEffect = createShotEffectFactory()
  const outline: [number, number][] = [
    [0, -2.05], [0.52, -1.48], [0.78, -0.75], [0.82, 0.65],
    [0.68, 1.35], [0.4, 1.65], [-0.4, 1.65], [-0.68, 1.35],
    [-0.82, 0.65], [-0.78, -0.75], [-0.52, -1.48],
  ]
  const hullPositions: number[] = []
  const hullColors: number[] = []
  const hullIndices: number[] = []
  const bands = [
    { y: 0.12, width: 0.52, length: 0.82, color: 0x4c291b },
    { y: 0.36, width: 0.8, length: 0.92, color: 0x704024 },
    { y: 0.59, width: 0.93, length: 0.97, color: 0x92562e },
    { y: 0.82, width: 1, length: 1, color: 0x704024 },
  ]
  for (const band of bands) {
    const color = new THREE.Color(band.color)
    for (const [x, z] of outline) {
      hullPositions.push(x * band.width, band.y, z * band.length)
      hullColors.push(color.r, color.g, color.b)
    }
  }
  for (let band = 0; band < bands.length - 1; band++) {
    for (let i = 0; i < outline.length; i++) {
      const a = band * outline.length + i
      const b = band * outline.length + (i + 1) % outline.length
      const c = a + outline.length
      const d = b + outline.length
      hullIndices.push(a, b, c, b, d, c)
    }
  }
  const hullGeometry = new THREE.BufferGeometry()
  hullGeometry.setAttribute('position', new THREE.Float32BufferAttribute(hullPositions, 3))
  hullGeometry.setAttribute('color', new THREE.Float32BufferAttribute(hullColors, 3))
  hullGeometry.setIndex(hullIndices)
  hullGeometry.computeVertexNormals()

  const deckShape = new THREE.Shape()
  outline.forEach(([x, z], i) => i === 0 ? deckShape.moveTo(x, -z) : deckShape.lineTo(x, -z))
  deckShape.closePath()
  const deckGeometry = new THREE.ShapeGeometry(deckShape)
  deckGeometry.rotateX(-Math.PI / 2)

  const hullMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })
  const otherHullMaterial = new THREE.MeshStandardMaterial({
    color: 0xe9a3a0, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide,
  })
  const deckMaterial = new THREE.MeshStandardMaterial({ color: 0xc99758, roughness: 1 })
  const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x51321e, roughness: 0.9 })
  const trimMaterial = new THREE.MeshStandardMaterial({ color: 0xe0b66f, roughness: 0.8 })
  const ropeMaterial = new THREE.MeshStandardMaterial({ color: 0x9b8055, roughness: 1 })
  const cannonMaterial = new THREE.MeshStandardMaterial({ color: 0x303d3e, roughness: 0.8 })
  const sailMaterial = new THREE.MeshStandardMaterial({
    color: 0xece2c9, roughness: 1, side: THREE.DoubleSide,
  })
  const windVectors: Readonly<Record<string, { x: number, z: number }>> = {
    n: { x: 0, z: -1 },
    ne: { x: Math.SQRT1_2, z: -Math.SQRT1_2 },
    e: { x: 1, z: 0 },
    se: { x: Math.SQRT1_2, z: Math.SQRT1_2 },
    s: { x: 0, z: 1 },
    sw: { x: -Math.SQRT1_2, z: Math.SQRT1_2 },
    w: { x: -1, z: 0 },
    nw: { x: -Math.SQRT1_2, z: -Math.SQRT1_2 },
  }
  const calmSailScale = 0.35
  const sailScalePerMS = 0.125
  const maxSailScale = 1.85

  const sailPositions: number[] = []
  const sailIndices: number[] = []
  const columns = 12
  const rows = 8
  for (let row = 0; row <= rows; row++) {
    const v = row / rows
    const width = THREE.MathUtils.lerp(0.7, 0.82, v)
    for (let column = 0; column <= columns; column++) {
      const u = column / columns
      sailPositions.push((u * 2 - 1) * width, 1.38 + v * 1.7, 0.08 + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.3)
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column
        sailIndices.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1)
      }
    }
  }
  const sailGeometry = new THREE.BufferGeometry()
  sailGeometry.setAttribute('position', new THREE.Float32BufferAttribute(sailPositions, 3))
  sailGeometry.setIndex(sailIndices)
  sailGeometry.computeVertexNormals()

  const mastGeometry = new THREE.CylinderGeometry(0.045, 0.075, 2.75, 8)
  const cannonGeometry = new THREE.CylinderGeometry(0.075, 0.105, 0.48, 8)
  const cannonBaseGeometry = new THREE.BoxGeometry(0.28, 0.12, 0.36)
  const plankLineGeometry = new THREE.BoxGeometry(0.012, 0.012, 2.55)
  const hatchGeometry = new THREE.BoxGeometry(0.55, 0.06, 0.5)
  const sternGeometry = new THREE.BoxGeometry(0.65, 0.2, 0.28)
  const beamGeometry = new THREE.CylinderGeometry(1, 1, 1, 6)

  function positionBeam(mesh: THREE.Mesh, start: THREE.Vector3, end: THREE.Vector3, radius: number): void {
    const direction = end.clone().sub(start)
    mesh.position.copy(start).add(end).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
    mesh.scale.set(radius, start.distanceTo(end), radius)
  }

  function beam(start: THREE.Vector3, end: THREE.Vector3, radius: number, material: THREE.Material): THREE.Mesh {
    const mesh = new THREE.Mesh(beamGeometry, material)
    positionBeam(mesh, start, end, radius)
    return mesh
  }

  return function createSailingShip(isOtherPlayer: boolean) {
    const group = new THREE.Group()
    group.name = 'sailing-ship'
    group.add(new THREE.Mesh(hullGeometry, isOtherPlayer ? otherHullMaterial : hullMaterial))
    const deck = new THREE.Mesh(deckGeometry, deckMaterial)
    deck.position.y = 0.825
    group.add(deck)

    for (let i = 0; i < outline.length; i++) {
      const [x1, z1] = outline[i]
      const [x2, z2] = outline[(i + 1) % outline.length]
      group.add(beam(new THREE.Vector3(x1, 0.84, z1), new THREE.Vector3(x2, 0.84, z2), 0.045, trimMaterial))
    }
    for (const x of [-0.48, -0.24, 0, 0.24, 0.48]) {
      const line = new THREE.Mesh(plankLineGeometry, woodMaterial)
      line.position.set(x, 0.835, 0.05)
      group.add(line)
    }
    const hatch = new THREE.Mesh(hatchGeometry, woodMaterial)
    hatch.position.set(0, 0.87, 0.95)
    group.add(hatch)
    const stern = new THREE.Mesh(sternGeometry, woodMaterial)
    stern.position.set(0, 0.92, 1.38)
    group.add(stern)

    const masts: { group: THREE.Group; ropes: THREE.Mesh[] }[] = []
    const cannons: { group: THREE.Group; effect: ReturnType<typeof createShotEffect> }[] = []
    const sails: THREE.Mesh[] = []
    let sailAngle = 0
    let sailScale = calmSailScale

    function addMast(): void {
      const mast = new THREE.Group()
      mast.name = 'mast'
      const pole = new THREE.Mesh(mastGeometry, woodMaterial)
      pole.position.y = 2.2
      const sail = new THREE.Mesh(sailGeometry, sailMaterial)
      sail.name = 'sail'
      sail.rotation.y = sailAngle
      sail.scale.z = sailScale
      sails.push(sail)
      const start = new THREE.Vector3(0, 3.48, 0)
      const ropes = [
        beam(start, new THREE.Vector3(-0.7, 0.88, 0.75), 0.012, ropeMaterial),
        beam(start, new THREE.Vector3(0.7, 0.88, 0.75), 0.012, ropeMaterial),
        beam(start, new THREE.Vector3(0, 0.88, -1.8), 0.012, ropeMaterial),
      ]
      mast.add(
        pole, sail,
        beam(new THREE.Vector3(-0.9, 3.1, 0), new THREE.Vector3(0.9, 3.1, 0), 0.04, woodMaterial),
        beam(new THREE.Vector3(-0.76, 1.36, 0), new THREE.Vector3(0.76, 1.36, 0), 0.03, woodMaterial),
        ...ropes,
      )
      group.add(mast)
      masts.push({ group: mast, ropes })
    }

    function addCannon(): void {
      const mount = new THREE.Group()
      mount.name = 'cannon-mount'
      const base = new THREE.Mesh(cannonBaseGeometry, woodMaterial)
      base.position.y = 0.9
      const cannon = new THREE.Mesh(cannonGeometry, cannonMaterial)
      cannon.name = 'bow-cannon'
      cannon.rotation.x = -Math.PI / 2
      cannon.position.set(0, 1.03, -0.08)
      const effect = createShotEffect(cannon)
      effect.group.position.set(0, 1.18, -0.32)
      mount.add(base, cannon, effect.group)
      group.add(mount)
      cannons.push({ group: mount, effect })
    }

    function setAppearance(
      mastPositions: readonly number[],
      cannonPositions: readonly { x: number; z: number }[],
    ): void {
      while (masts.length < mastPositions.length) addMast()
      while (cannons.length < cannonPositions.length) addCannon()
      hatch.visible = mastPositions.length === 1
      stern.visible = mastPositions.length > 1
      for (let i = 0; i < masts.length; i++) {
        const position = mastPositions[i]
        const mast = masts[i]
        mast.group.visible = position !== undefined
        if (position === undefined) continue
        mast.group.position.z = position
        const sideZ = THREE.MathUtils.clamp(position + 0.75, -1, 1.25) - position
        const frontZ = Math.max(-1.8, position - 1.8) - position
        const start = new THREE.Vector3(0, 3.48, 0)
        positionBeam(mast.ropes[0], start, new THREE.Vector3(-0.7, 0.88, sideZ), 0.012)
        positionBeam(mast.ropes[1], start, new THREE.Vector3(0.7, 0.88, sideZ), 0.012)
        positionBeam(mast.ropes[2], start, new THREE.Vector3(0, 0.88, frontZ), 0.012)
      }
      for (let i = 0; i < cannons.length; i++) {
        const position = cannonPositions[i]
        cannons[i].group.visible = position !== undefined
        if (position !== undefined) cannons[i].group.position.set(position.x, 0, position.z)
      }
    }

    function playShot(): void {
      for (const cannon of cannons) {
        if (cannon.group.visible) cannon.effect.play()
      }
    }

    function updateShot(delta: number): void {
      for (const cannon of cannons) cannon.effect.update(delta)
    }

    function updateWind(direction: string, speedMS: number, heading: number, delta: number): void {
      const vector = direction === 'calm' ? undefined : windVectors[direction]
      if (direction !== 'calm' && !vector) throw new RangeError(`Unknown wind direction: ${direction}`)
      const localX = vector ? Math.cos(heading) * vector.x - Math.sin(heading) * vector.z : 0
      const localZ = vector ? Math.sin(heading) * vector.x + Math.cos(heading) * vector.z : 1
      let targetAngle = vector ? Math.atan2(localX, localZ) : 0
      if (targetAngle > Math.PI / 2) targetAngle -= Math.PI
      else if (targetAngle < -Math.PI / 2) targetAngle += Math.PI
      const inflation = Math.min(calmSailScale + speedMS * sailScalePerMS, maxSailScale)
      const billowDirection = vector
        ? Math.sign(localX * Math.sin(targetAngle) + localZ * Math.cos(targetAngle)) || 1
        : Math.sign(sailScale) || 1
      const targetScale = inflation * billowDirection
      const amount = 1 - Math.exp(-8 * delta)
      const angleDifference = Math.atan2(
        Math.sin(2 * (targetAngle - sailAngle)), Math.cos(2 * (targetAngle - sailAngle)),
      ) / 2
      sailAngle += angleDifference * amount
      sailScale += (targetScale - sailScale) * amount
      for (const sail of sails) {
        sail.rotation.y = sailAngle
        sail.scale.z = sailScale
      }
    }

    return { group, setAppearance, playShot, updateShot, updateWind }
  }
}
