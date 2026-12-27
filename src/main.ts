import './styles/base.css'
import './styles/menu.css'
import './styles/game.css'
import { en } from './assets/strings/en'
import { devFeaturesEnabled } from './dev-features'
import { startGame, type ControlMode } from './game/game'

document.title = en.title

const app = document.querySelector<HTMLDivElement>('#app')
if (!app) {
  throw new Error('Application root not found')
}

const main = document.createElement('main')
main.className = 'menu'
const heading = document.createElement('h1')
const nicknameLabel = document.createElement('label')
const nicknameInput = document.createElement('input')
const controlsLabel = document.createElement('label')
const controlsSelect = document.createElement('select')
const playButton = document.createElement('button')
const errorMessage = document.createElement('p')
let botCountInput: HTMLInputElement | undefined
let botCountError: HTMLParagraphElement | undefined

heading.textContent = en.title
nicknameLabel.textContent = en.nicknameLabel
nicknameLabel.htmlFor = 'nickname'
nicknameInput.id = 'nickname'
nicknameInput.name = 'nickname'
nicknameInput.type = 'text'
nicknameInput.autocomplete = 'username'
nicknameInput.placeholder = en.nicknamePlaceholder
controlsLabel.textContent = en.controlsLabel
controlsLabel.htmlFor = 'controls'
controlsSelect.id = 'controls'
for (const [value, label] of [
  ['keyboard', en.keyboardOption],
  ['mouse', en.mouseOption],
] as const) {
  const option = document.createElement('option')
  option.value = value
  option.textContent = label
  controlsSelect.append(option)
}
playButton.type = 'button'
playButton.textContent = en.play
playButton.disabled = true
function updatePlayButton(): void {
  const botCount = botCountInput?.valueAsNumber ?? 0
  const validBotCount = Number.isSafeInteger(botCount) && botCount >= 0
  if (botCountError) botCountError.textContent = validBotCount ? '' : en.botCountError
  playButton.disabled = nicknameInput.value.trim().length === 0 || !validBotCount
}
nicknameInput.addEventListener('input', updatePlayButton)
errorMessage.className = 'error'
errorMessage.setAttribute('role', 'alert')
playButton.addEventListener('click', () => {
  const nickname = nicknameInput.value.trim()
  if (!nickname) return

  const mode: ControlMode = controlsSelect.value === 'mouse' ? 'mouse' : 'keyboard'
  const botCount = botCountInput?.valueAsNumber ?? 0
  if (!Number.isSafeInteger(botCount) || botCount < 0) {
    updatePlayButton()
    return
  }
  if (startGame(app, nickname, mode, botCount, () => {
    app.append(main)
    nicknameInput.focus()
  })) {
    errorMessage.textContent = ''
    main.remove()
  } else {
    errorMessage.textContent = en.graphicsError
  }
})
main.append(heading, nicknameLabel, nicknameInput, controlsLabel, controlsSelect)
if (devFeaturesEnabled) {
  const botCountLabel = document.createElement('label')
  botCountInput = document.createElement('input')
  botCountError = document.createElement('p')
  botCountLabel.textContent = en.botCountLabel
  botCountLabel.htmlFor = 'bot-count'
  botCountInput.id = 'bot-count'
  botCountInput.type = 'number'
  botCountInput.min = '0'
  botCountInput.step = '1'
  botCountInput.value = '0'
  botCountInput.setAttribute('aria-describedby', 'bot-count-error')
  botCountError.id = 'bot-count-error'
  botCountError.className = 'error'
  botCountError.setAttribute('role', 'status')
  botCountInput.addEventListener('input', updatePlayButton)
  main.append(botCountLabel, botCountInput, botCountError)
}
main.append(playButton, errorMessage)
app.append(main)
