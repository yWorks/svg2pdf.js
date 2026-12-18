import { describe, it, expect } from 'vitest'
import { svg2pdf } from '../../src/svg2pdf'
import jsPDF from 'jspdf'
import { loadSvg } from '../utils/loadSvg'

function getFormObjects(content: string) {
  return Array.from(
    content.matchAll(
      /\/Subtype \/Form[^]*?\/BBox \[([^\]]+)\][^]*?stream\r?\n([^]*?)\r?\nendstream/g
    )
  ).map(([, box, operations]) => ({ box: box.trim().split(/\s+/).map(Number), operations }))
}

describe('svg-use', () => {
  it('svg-use', async () => {
    const { svgElement, width, height } = await loadSvg('/test/svg-use/svg-use.svg')
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./svg-use.pdf')
  })

  it('creates nondegenerate form bounds before drawing definition-only text', async () => {
    const { svgElement, width, height } = await loadSvg('/test/svg-use/text-references.svg')
    const pdf = new jsPDF('p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf)

    const streams = getFormObjects(pdf.output())
    for (const text of [
      'Definition text',
      'Direct control',
      'Anchored heading',
      'Span one',
      'Clip this label'
    ]) {
      const form = streams.find(({ operations }) => operations.includes(`(${text})`))
      expect(form, text).toBeDefined()
      const [x0, y0, x1, y1] = form!.box
      expect(x1 - x0, text).toBeGreaterThan(20)
      expect(y1 - y0, text).toBeGreaterThan(10)
    }

    expect(
      streams.filter(({ operations }) => operations.includes('(Definition text)'))
    ).toHaveLength(1)
    expect(
      streams.find(({ operations }) => operations.includes('(Clip this label)'))!.operations
    ).toContain('W')
  })

  it('uses the rendered font to size local text forms', async () => {
    const { svgElement, width, height } = await loadSvg('/test/svg-use/text-reference-fonts.svg')
    const pdf = new jsPDF('l', 'pt', [width, height])
    await svg2pdf(svgElement, pdf)

    const streams = getFormObjects(pdf.output())
    const cases = [
      { text: 'Counting wide glyphs ABCD', size: 34 },
      { text: 'Explicit font at sixteen', size: 16 },
      { text: 'Inherited font from use', size: 34 }
    ]
    for (const { text, size } of cases) {
      const forms = streams.filter(({ operations }) => operations.includes(`(${text})`))
      expect(forms, text).toHaveLength(1)
      const [form] = forms
      expect(form.operations, text).toMatch(new RegExp(`/F\\d+ ${size}(?:\\.0*)? Tf`))
      pdf.setFont('helvetica')
      pdf.setFontSize(size)
      expect(form.box[2], text).toBeGreaterThanOrEqual(30 + pdf.getTextWidth(text))
    }
  })
})
