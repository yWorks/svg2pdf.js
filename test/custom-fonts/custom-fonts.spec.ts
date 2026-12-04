import { describe, it, expect } from 'vitest'
import { svg2pdf } from '../../src/svg2pdf'
import { parseFontFamilies } from '../../src/utils/fonts'
import jsPDF from 'jspdf'
import { loadSvg } from '../utils/loadSvg'

describe('custom-fonts', () => {
  it('parses an unquoted non-ASCII family name', () => {
    expect(parseFontFamilies('微软雅黑')).toEqual(['微软雅黑'])
  })

  it('preserves Unicode space separators in unquoted font names', () => {
    expect(parseFontFamilies('Fira\u00a0Code, Open\u202fSans, serif')).toEqual([
      'Fira Code',
      'Open Sans',
      'serif'
    ])
  })

  it('keeps an escaped comma inside an unquoted family name', () => {
    expect(parseFontFamilies(String.raw`A\,B, serif`)).toEqual(['A,B', 'serif'])
  })

  it('skips comments between words and keeps comment text inside quotes', () => {
    expect(parseFontFamilies('Foo/* comment */Bar, "/* literal */", serif')).toEqual([
      'Foo Bar',
      '/* literal */',
      'serif'
    ])
  })

  it.each([
    'Batang',
    '바탕, Batang, serif',
    '"Missing, Font", 바탕, Batang, serif',
    String.raw`Missing\, Font, 바탕, \42 atang, serif`,
    String.raw`"Ba\74 ang", serif`
  ])('embeds the registered font selected by %s', async familyList => {
    const { svgElement, width, height } = await loadSvg('/test/custom-fonts/custom-fonts.svg')
    svgElement.querySelector('text')!.setAttribute('font-family', familyList)
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    const fontData = await fetch('/test/custom-fonts/Batang.ttf')
      .then(r => r.arrayBuffer())
      .then(buffer => {
        const bytes = new Uint8Array(buffer)
        let binary = ''
        for (let i = 0; i < bytes.byteLength; i++) {
          binary += String.fromCharCode(bytes[i])
        }
        return binary
      })
    pdf.addFileToVFS('/test/custom-fonts/Batang.ttf', fontData)
    pdf.addFont('/test/custom-fonts/Batang.ttf', 'Batang', 'normal')

    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./custom-fonts.pdf')
  })
})
