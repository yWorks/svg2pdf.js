/**
 * @param {AttributeState} attributeState
 * @param {string[]} fontFamilies
 * @return {string}
 */
import { AttributeState } from '../context/attributestate'
import { Context } from '../context/context'
import { jsPDF } from 'jspdf'
import { tokenize, TokenType } from '@csstools/css-tokenizer'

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

export function parseFontFamilies(value: string): FontFamily[] {
  const families: FontFamily[] = []
  let words: string[] = []
  let quoted = false

  for (const token of tokenize({ css: value })) {
    const type = token[0]
    // Preserve the whitespace separators accepted by the previous parser.
    if (
      type === TokenType.Whitespace ||
      type === TokenType.Comment ||
      (type === TokenType.Delim && /^\s$/.test(token[1]))
    ) {
      continue
    }
    if (type === TokenType.Comma || type === TokenType.EOF) {
      if (type === TokenType.EOF && !words.length && !families.length) return []
      if (!words.length) throw new Error('Invalid font-family list')
      families.push(words.join(' '))
      words = []
      quoted = false
    } else if (!quoted && type === TokenType.Ident) {
      words.push(token[4].value)
    } else if (!words.length && type === TokenType.String) {
      words.push(token[4].value)
      quoted = true
    } else {
      throw new Error('Invalid font-family list')
    }
  }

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
