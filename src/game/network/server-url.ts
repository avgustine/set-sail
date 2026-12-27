export function getServerUrl(pageUrl: string, development: boolean, configured?: string): string {
  if (configured !== undefined) {
    const url = new URL(configured)
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
      throw new Error('VITE_GAME_SERVER_URL must use HTTP or WebSocket')
    }
    return url.href
  }
  const url = new URL(pageUrl)
  if (development) url.port = '2567'
  return url.origin
}
