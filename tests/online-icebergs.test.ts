import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createOnlineIcebergs } from '../src/game/network/online-icebergs.ts'

test('online icebergs follow server state and are removed when they leave interest', () => {
  const scene = new THREE.Scene()
  const icebergs = createOnlineIcebergs(scene, { value: 0 })
  const serverIcebergs = new Map([['ice', { x: 12, z: -8, radius: 3, ttlSeconds: 20 }]])

  icebergs.update(serverIcebergs, 1)
  assert.equal(scene.children.length, 1)
  const visual = scene.children[0]
  assert.ok(visual instanceof THREE.Group)
  assert.equal(visual.position.x, 12)
  assert.equal(visual.position.z, -8)
  assert.equal(visual.children.length, 3)

  serverIcebergs.clear()
  icebergs.update(serverIcebergs, 2)
  assert.equal(scene.children.length, 0)
  icebergs.dispose()
})
