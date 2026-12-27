import * as THREE from 'three'

interface WeatherProfile {
  cloudiness: number
  cloudDensity: number
  darkness: number
  raininess: number
  rainDensity: number
  waveStrength: number
  cloudColor: THREE.Color
  sky: THREE.Color
  skyTint: THREE.Color
  skyTintStrength: number
  ambientColor: THREE.Color
  groundColor: THREE.Color
  sunlightColor: THREE.Color
  ambientIntensity: number
  ambientMultiplier: number
  sunlightIntensity: number
  sunlightMultiplier: number
}

export interface WeatherAppearance {
  sky: THREE.Color
  ambientColor: THREE.Color
  groundColor: THREE.Color
  sunlightColor: THREE.Color
  ambientIntensity: number
  sunlightIntensity: number
}

const whiteClouds = new THREE.Color(0xffffff)
const rainySky = new THREE.Color(0x5f6e7b)
const cloudy = {
  cloudiness: 1,
  cloudColor: whiteClouds,
  sky: new THREE.Color(0x818e9a),
  skyTint: rainySky,
  ambientColor: new THREE.Color(0xb7c9dc),
  groundColor: new THREE.Color(0x344653),
  sunlightColor: new THREE.Color(0xc3d1dc),
  ambientIntensity: 1.05,
  sunlightIntensity: 0.5,
}

const profiles: Readonly<Record<string, WeatherProfile>> = {
  sunny: {
    cloudiness: 0, cloudDensity: 0, darkness: 0, raininess: 0, rainDensity: 0, waveStrength: 1, cloudColor: whiteClouds,
    sky: new THREE.Color(0x86bdd0), skyTint: rainySky, skyTintStrength: 0,
    ambientColor: new THREE.Color(0xe4f6ff), groundColor: new THREE.Color(0x215369),
    sunlightColor: new THREE.Color(0xffffff),
    ambientIntensity: 2, ambientMultiplier: 1, sunlightIntensity: 2, sunlightMultiplier: 1,
  },
  overcast: {
    ...cloudy, cloudDensity: 0, darkness: 0, raininess: 0, rainDensity: 0, waveStrength: 1,
    skyTintStrength: 0, ambientMultiplier: 1, sunlightMultiplier: 1,
  },
  rain: {
    ...cloudy, cloudDensity: 0, darkness: 0, raininess: 1, rainDensity: 1, waveStrength: 1.65,
    skyTintStrength: 0.6, ambientMultiplier: 0.85, sunlightMultiplier: 0.7,
  },
  thunderstorm: {
    cloudiness: 1, cloudDensity: 1, darkness: 0.2, raininess: 1, rainDensity: 2.5, waveStrength: 2.6,
    cloudColor: new THREE.Color(0x4d5869),
    sky: new THREE.Color(0x303b4b), skyTint: new THREE.Color(0x1d2634), skyTintStrength: 0.55,
    ambientColor: new THREE.Color(0x7d8d9f), groundColor: new THREE.Color(0x202c36),
    sunlightColor: new THREE.Color(0x718198),
    ambientIntensity: 0.8, ambientMultiplier: 0.8, sunlightIntensity: 0.35, sunlightMultiplier: 0.65,
  },
}

export function getWeatherProfile(name: string): WeatherProfile | undefined {
  return Object.hasOwn(profiles, name) ? profiles[name] : undefined
}

export function mixWeatherAppearance(distribution: ReadonlyMap<string, number>): WeatherAppearance {
  const sky = new THREE.Color(0, 0, 0)
  const tint = new THREE.Color(0, 0, 0)
  const ambientColor = new THREE.Color(0, 0, 0)
  const groundColor = new THREE.Color(0, 0, 0)
  const sunlightColor = new THREE.Color(0, 0, 0)
  let tintStrength = 0
  let ambientIntensity = 0
  let ambientMultiplier = 0
  let sunlightIntensity = 0
  let sunlightMultiplier = 0

  function addColor(target: THREE.Color, color: THREE.Color, weight: number): void {
    target.r += color.r * weight
    target.g += color.g * weight
    target.b += color.b * weight
  }

  for (const [name, weight] of distribution) {
    const profile = getWeatherProfile(name)
    if (!profile) throw new Error(`Unsupported server weather: ${name}`)
    addColor(sky, profile.sky, weight)
    const tintWeight = weight * profile.skyTintStrength
    addColor(tint, profile.skyTint, tintWeight)
    tintStrength += tintWeight
    addColor(ambientColor, profile.ambientColor, weight)
    addColor(groundColor, profile.groundColor, weight)
    addColor(sunlightColor, profile.sunlightColor, weight)
    ambientIntensity += profile.ambientIntensity * weight
    ambientMultiplier += profile.ambientMultiplier * weight
    sunlightIntensity += profile.sunlightIntensity * weight
    sunlightMultiplier += profile.sunlightMultiplier * weight
  }
  sky.multiplyScalar(1 - tintStrength).add(tint)
  return {
    sky, ambientColor, groundColor, sunlightColor,
    ambientIntensity: ambientIntensity * ambientMultiplier,
    sunlightIntensity: sunlightIntensity * sunlightMultiplier,
  }
}
