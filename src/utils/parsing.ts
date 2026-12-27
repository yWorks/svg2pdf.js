/**
 * parses a comma, sign and/or whitespace separated string of floats and returns
 * the single floats in an array
 */
import { ContextColors } from '../context/attributestate'
import { RGBColor } from './rgbcolor'

export function parseFloats(str: string): number[] {
  const floats = []
  const regex = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g
  let match
  while ((match = regex.exec(str))) {
    floats.push(parseFloat(match[0]))
  }
  return floats
}

const SRGB_COMPONENT = '(?:none|[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?%?)'
const SRGB_COLOR_RE = new RegExp(
  `^\\s*color\\(\\s*srgb\\s+(${SRGB_COMPONENT})\\s+(${SRGB_COMPONENT})\\s+(${SRGB_COMPONENT})(?:\\s*\\/\\s*(${SRGB_COMPONENT}))?\\s*\\)\\s*$`,
  'i'
)

function parseUnitComponent(token: string): number {
  if (token.toLowerCase() === 'none') {
    return 0
  }
  const value = parseFloat(token)
  const normalized = token.endsWith('%') ? value / 100 : value
  return Math.min(1, Math.max(0, normalized))
}

function parseSrgbColor(colorString: string): RGBColor | null {
  const match = SRGB_COLOR_RE.exec(colorString)
  if (!match) {
    return null
  }
  const r = Math.round(parseUnitComponent(match[1]) * 255)
  const g = Math.round(parseUnitComponent(match[2]) * 255)
  const b = Math.round(parseUnitComponent(match[3]) * 255)
  const color = new RGBColor(`rgb(${r},${g},${b})`)
  if (match[4] !== undefined) {
    color.a = parseUnitComponent(match[4])
  }
  return color
}

/**
 * extends RGBColor by rgba and CSS Color 4 color(srgb ...) colors as RGBColor is not capable of them
 * currentcolor: the color to return if colorString === 'currentcolor'
 */
export function parseColor(colorString: string, contextColors: ContextColors | null): RGBColor {
  if (colorString === 'transparent') {
    const transparent = new RGBColor('rgb(0,0,0)')
    transparent.a = 0
    return transparent
  }

  if (contextColors && colorString.toLowerCase() === 'currentcolor') {
    return contextColors.color || new RGBColor('rgb(0,0,0)')
  }

  if (contextColors && colorString.toLowerCase() === 'context-stroke') {
    return contextColors.contextStroke || new RGBColor('rgb(0,0,0)')
  }

  if (contextColors && colorString.toLowerCase() === 'context-fill') {
    return contextColors.contextFill || new RGBColor('rgb(0,0,0)')
  }

  const srgbColor = parseSrgbColor(colorString)
  if (srgbColor) {
    return srgbColor
  }

  const match = /\s*rgba\(((?:[^,)]*,){3}[^,)]*)\)\s*/.exec(colorString)
  if (match) {
    const floats = parseFloats(match[1])
    const color = new RGBColor('rgb(' + floats.slice(0, 3).join(',') + ')')
    color.a = floats[3]
    return color
  } else {
    return new RGBColor(colorString)
  }
}
