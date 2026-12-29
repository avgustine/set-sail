const adjectives = [
  'One-Legged', 'Red', 'Black', 'Stormy', 'Silver', 'Fearless', 'Sly', 'Salty', 'Crooked', 'Daring',
] as const

const pirateNames = [
  'Willy', 'Beard', 'Jack', 'Anne', 'Flint', 'Morgan', 'Bonny', 'Rook', 'Drake', 'Nell',
] as const

const suffixCharacters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export function createRandomNickname(random: () => number = Math.random): string {
  const adjective = adjectives[Math.floor(random() * adjectives.length)]
  const name = pirateNames[Math.floor(random() * pirateNames.length)]
  if (!adjective || !name) throw new RangeError('Random value must be in [0, 1)')
  const suffix = Array.from({ length: 4 }, () =>
    suffixCharacters[Math.floor(random() * suffixCharacters.length)],
  ).join('')
  const nickname = `${adjective} ${name}#${suffix}`
  return nickname.length <= 24 ? nickname : nickname.slice(0, 24)
}
