import { describe, it, expect } from 'vitest'
import { svg2pdf } from '../../src/svg2pdf'
import jsPDF from 'jspdf'
import { loadSvg } from '../utils/loadSvg'

describe('patterns', () => {
  it('pattern-units', async () => {
    const { svgElement, width, height } = await loadSvg('/test/patterns/pattern-units.svg')
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./pattern-units.pdf')
  })

  it('patterns', async () => {
    const { svgElement, width, height } = await loadSvg('/test/patterns/patterns.svg')
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./patterns.pdf')
  })

  it('gradients-and-patterns-mixed', async () => {
    const { svgElement, width, height } = await loadSvg(
      '/test/patterns/gradients-and-patterns-mixed.svg'
    )
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./gradients-and-patterns-mixed.pdf')
  })

  it('pattern-xy-offset-userSpaceOnUse', async () => {
    const parser = new DOMParser()
    const svg = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
        <defs>
          <pattern id="p1" x="40" y="30" width="100" height="50" patternUnits="userSpaceOnUse">
            <rect x="0" y="0" width="100" height="50" fill="red"/>
          </pattern>
        </defs>
        <rect x="0" y="0" width="200" height="200" fill="url(#p1)"/>
      </svg>`,
      'image/svg+xml'
    ).documentElement
    const pdf = new jsPDF('p', 'pt', [200, 200])
    await svg2pdf(svg, pdf)
    const content = new TextDecoder('latin1').decode(pdf.output('arraybuffer'))
    expect(content).toContain('/BBox [0. 0. 100. 50.]')
    expect(content).toContain('/XStep 100.')
    expect(content).toContain('/YStep 50.')
    expect(content).toContain('/Matrix [1. 0. 0. -1. 40. 170.]')
  })

  it('pattern-xy-offset-objectBoundingBox', async () => {
    const parser = new DOMParser()
    const svg = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
        <defs>
          <pattern id="p2" x="0.2" y="0.1" width="0.5" height="0.25" patternUnits="objectBoundingBox">
            <rect x="0" y="0" width="100" height="25" fill="blue"/>
          </pattern>
        </defs>
        <rect x="10" y="20" width="200" height="100" fill="url(#p2)"/>
      </svg>`,
      'image/svg+xml'
    ).documentElement
    const pdf = new jsPDF('p', 'pt', [200, 200])
    await svg2pdf(svg, pdf)
    const content = new TextDecoder('latin1').decode(pdf.output('arraybuffer'))
    expect(content).toContain('/BBox [0. 0. 100. 25.]')
    expect(content).toContain('/XStep 100.')
    expect(content).toContain('/YStep 25.')
    expect(content).toContain('/Matrix [1. 0. 0. -1. 50. 170.]')
  })

  it('pattern-xy-offset-contentUnits-objectBoundingBox', async () => {
    const parser = new DOMParser()
    const svg = parser.parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
        <defs>
          <pattern id="p3" x="20" y="10" width="100" height="50" patternUnits="userSpaceOnUse" patternContentUnits="objectBoundingBox">
            <rect x="0" y="0" width="0.5" height="0.5" fill="green"/>
          </pattern>
        </defs>
        <rect x="0" y="0" width="200" height="100" fill="url(#p3)"/>
      </svg>`,
      'image/svg+xml'
    ).documentElement
    const pdf = new jsPDF('p', 'pt', [200, 200])
    await svg2pdf(svg, pdf)
    const content = new TextDecoder('latin1').decode(pdf.output('arraybuffer'))
    expect(content).toContain('/BBox [0. 0. 0.5 0.5]')
    expect(content).toContain('/XStep 0.5')
    expect(content).toContain('/YStep 0.5')
    expect(content).toContain('/Matrix [200. 0. 0. -100. 20. 190.]')
  })
})
