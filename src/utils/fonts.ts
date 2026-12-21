/**
 * @param {AttributeState} attributeState
 * @param {string[]} fontFamilies
 * @return {string}
 */
import { AttributeState } from '../context/attributestate'
import { Context } from '../context/context'
import { jsPDF } from 'jspdf'

export type FontFamily = string

export const fontAliases: { [key: string]: string } = {
  'sans-serif': 'helvetica',
  verdana: 'helvetica',
  arial: 'helvetica',

  fixed: 'courier',
  monospace: 'courier',
  terminal: 'courier',

  serif: 'times',
  cursive: 'times',
  fantasy: 'times'
}

function unescapeFontFamily(value: string): string {
  return value.replace(
    /\\(?:([0-9a-f]{1,6})(?:\r\n|[ \t\r\n\f])?|(\r\n|[\s\S]))/gi,
    (_, hex, escaped) => {
      if (!hex) return /^[\r\n\f]/.test(escaped) ? '' : escaped

      const codePoint = parseInt(hex, 16)
      if (codePoint === 0 || codePoint > 0x10ffff || (codePoint >= 0xd800 && codePoint <= 0xdfff)) {
        return '\ufffd'
      }
      if (codePoint <= 0xffff) return String.fromCharCode(codePoint)
      const supplementary = codePoint - 0x10000
      return String.fromCharCode(0xd800 + (supplementary >> 10), 0xdc00 + (supplementary & 0x3ff))
    }
  )
}

export function parseFontFamilies(value: string): FontFamily[] {
  const families: FontFamily[] = []
  let words: string[] = []
  let quoted = false
  // Match whole quoted strings and escaped characters before looking for separators.
  const tokens =
    /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\/\*[\s\S]*?(?:\*\/|$)|(?:\\(?:[0-9a-f]{1,6}(?:\r\n|[ \t\r\n\f])?|[^\r\n\f])|[\w-]|(?!\s)[\u0080-\uffff])+|,|\s+/gi

  let offset = 0
  while (offset < value.length) {
    const match = tokens.exec(value)
    if (!match || match.index !== offset) throw new Error('Invalid font-family list')
    offset = tokens.lastIndex
    const token = match[0]
    if (!token.trim() || token.slice(0, 2) === '/*') continue

    if (token === ',') {
      if (!words.length) throw new Error('Invalid font-family list')
      families.push(words.join(' '))
      words = []
      quoted = false
    } else if (token[0] === '"' || token[0] === "'") {
      if (words.length) throw new Error('Invalid font-family list')
      words.push(unescapeFontFamily(token.slice(1, -1)))
      quoted = true
    } else {
      if (quoted) throw new Error('Invalid font-family list')
      words.push(unescapeFontFamily(token))
    }
  }

  if (words.length) families.push(words.join(' '))
  else if (families.length) throw new Error('Invalid font-family list')
  return families
}

export function findFirstAvailableFontFamily(
  attributeState: AttributeState,
  fontFamilies: FontFamily[],
  context: Context
): FontFamily {
  const fontType = combineFontStyleAndFontWeight(
    attributeState.fontStyle,
    attributeState.fontWeight
  )

  const availableFonts = context.pdf.getFontList()
  let firstAvailable = ''
  const fontIsAvailable = fontFamilies.some(font => {
    const availableStyles = availableFonts[font]
    if (availableStyles && availableStyles.indexOf(fontType) >= 0) {
      firstAvailable = font
      return true
    }

    font = font.toLowerCase()
    if (fontAliases.hasOwnProperty(font)) {
      firstAvailable = font
      return true
    }

    return false
  })

  if (!fontIsAvailable) {
    firstAvailable = 'times'
  }

  return firstAvailable
}

const isJsPDF23: boolean = (() => {
  const parts = jsPDF.version.split('.')
  return parseFloat(parts[0]) === 2 && parseFloat(parts[1]) === 3
})()

export function combineFontStyleAndFontWeight(
  fontStyle: string,
  fontWeight: number | string
): string {
  if (isJsPDF23) {
    return fontWeight == 400
      ? fontStyle == 'italic'
        ? 'italic'
        : 'normal'
      : fontWeight == 700 && fontStyle !== 'italic'
        ? 'bold'
        : fontStyle + '' + fontWeight
  } else {
    return fontWeight == 400 || fontWeight === 'normal'
      ? fontStyle === 'italic'
        ? 'italic'
        : 'normal'
      : (fontWeight == 700 || fontWeight === 'bold') && fontStyle === 'normal'
        ? 'bold'
        : (fontWeight == 700 ? 'bold' : fontWeight) + '' + fontStyle
  }
}
