import assert from 'node:assert/strict'
import test from 'node:test'
import { getServerUrl } from '../src/game/network/server-url.ts'

test('server endpoint uses the development host or production origin', () => {
  assert.equal(getServerUrl('http://localhost:5173/game', true), 'http://localhost:2567')
  assert.equal(getServerUrl('http://192.168.1.12:5173/', true), 'http://192.168.1.12:2567')
  assert.equal(getServerUrl('https://example.com/game', false), 'https://example.com')
  assert.equal(getServerUrl('http://[::1]:5173/', true), 'http://[::1]:2567')
})

test('an explicit endpoint is used and invalid endpoints are rejected', () => {
  assert.equal(getServerUrl('http://localhost/', true, 'wss://example.com/game'), 'wss://example.com/game')
  assert.throws(() => getServerUrl('http://localhost/', true, ''))
  assert.throws(() => getServerUrl('http://localhost/', true, 'ftp://example.com'), /HTTP or WebSocket/)
})
