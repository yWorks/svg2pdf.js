import { describe, expect, it, vi } from 'vitest'
import jsPDF from 'jspdf'
import { svg2pdf } from '../../src/svg2pdf'

function text(value: string, attributes = ''): string {
  return `<a href="#target"><text x="180" y="40" ${attributes}>${value}</text></a>`
}

async function render(contents: string) {
  const svg = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100" font-family="courier" font-size="20">${contents}</svg>`,
    'image/svg+xml'
  ).documentElement
  const pdf = new jsPDF('landscape', 'pt', [400, 100])
  const draw = vi.spyOn(pdf, 'text')
  const link = vi.spyOn(pdf, 'link')
  document.body.appendChild(svg)
  try {
    await svg2pdf(svg, pdf)
  } finally {
    svg.remove()
  }
  return {
    runs: draw.mock.calls.map(([, x, , options]) => ({
      x,
      spacing: options?.charSpace ?? 0
    })),
    links: link.mock.calls,
    output: pdf.output()
  }
}

describe('letter-spacing', () => {
  it('writes the requested PDF character spacing without changing the next text', async () => {
    const { runs, output } = await render(
      text('Example Text', 'font-family="Arial" letter-spacing="10px"') + text('Next')
    )
    expect(runs.map(run => run.spacing)).toEqual([10, 0])
    expect(output).toMatch(/\n10(?:\.0*)? Tc\n/)
  })

  it('inherits the computed length and resolves CSS overrides on the declaring element', async () => {
    const { runs } = await render(
      '<style>.tracked { letter-spacing: .25em }</style><g class="tracked">' +
        text('AB', 'font-size="12"') +
        text('CD', 'letter-spacing="inherit"') +
        text('EF', 'letter-spacing="normal"') +
        text('GH', 'font-size="12" letter-spacing="8" style="letter-spacing: -.25em"') +
        text('IJ', 'letter-spacing="0"') +
        text('KL', 'letter-spacing="invalid"') +
        text('MN', 'letter-spacing="initial"') +
        '</g>'
    )
    expect(runs.map(run => run.spacing)).toEqual([5, 5, 0, -3, 0, 5, 0])
  })

  it('applies a stylesheet matching the measurement text only once', async () => {
    const content = text('ABC', 'text-anchor="end"')
    const plain = await render(content)
    const spaced = await render('<style>text { letter-spacing: 4px !important }</style>' + content)
    expect(spaced.runs[0].spacing).toBe(4)
    expect(spaced.runs[0].x - plain.runs[0].x).toBeCloseTo(-8, 5)
    expect(spaced.links[0][2] - plain.links[0][2]).toBeCloseTo(8, 5)
  })

  it('uses only inter-character gaps for anchoring and link bounds', async () => {
    for (const [anchor, shift] of [
      ['start', 0],
      ['middle', -3],
      ['end', -6]
    ] as const) {
      const attrs = `text-anchor="${anchor}"`
      const { runs, links } = await render(
        text('ABC', attrs) + text('ABC', attrs + ' letter-spacing="3"')
      )
      expect(runs[1].x - runs[0].x).toBeCloseTo(shift, 5)
      expect(links[1][0]).toBeCloseTo(runs[1].x, 5)
      expect(links[1][2] - links[0][2]).toBeCloseTo(6, 5)
    }
  })

  it('shares a gap across adjacent runs, including nested overrides and relative offsets', async () => {
    const spans = 'AB<tspan dx="3">CD<tspan>EF</tspan></tspan>G'
    const spaced =
      'AB<tspan dx="3" letter-spacing="normal">CD<tspan letter-spacing="-2">EF</tspan></tspan>G'
    const { runs, links } = await render(text(spans) + text(spaced, 'letter-spacing="4"'))
    expect(runs.slice(4).map(run => run.spacing)).toEqual([4, 0, -2, 4])
    // AB adds 4 internally, then the three span boundaries add 2, -1 and 1. EF adds -2.
    const deltas = [0, 6, 5, 4]
    for (let i = 0; i < deltas.length; i++) {
      expect(runs[i + 4].x - runs[i].x).toBeCloseTo(deltas[i], 5)
    }
    expect(links[0][2]).toBeGreaterThan(0)
    expect(links[1][2] - links[0][2]).toBeCloseTo(4, 5)
  })

  it('starts fresh at an absolute position and skips trimmed runs', async () => {
    const contents = 'AB<tspan x="90">CD</tspan>   '
    const { runs } = await render(
      text(contents, 'text-anchor="end"') + text(contents, 'text-anchor="end" letter-spacing="3"')
    )
    const split = runs.length / 2
    for (const i of [0, 1]) {
      expect(runs[split + i].x - runs[i].x).toBeCloseTo(-3, 5)
    }
  })

  it('fits textLength to the spaced text and anchors the resulting width', async () => {
    const attrs = 'textLength="130" text-anchor="end"'
    const { runs, links } = await render(
      text('ABCD', attrs) +
        text('ABCD', attrs + ' letter-spacing="4"') +
        text('AB<tspan>CD</tspan>', attrs) +
        text('AB<tspan letter-spacing="normal">CD</tspan>', attrs + ' letter-spacing="4"')
    )
    expect(runs[1].spacing).toBeCloseTo(runs[0].spacing, 5)
    expect(runs[4].spacing - runs[2].spacing).toBeCloseTo(2, 5)
    expect(runs[5].spacing - runs[3].spacing).toBeCloseTo(-2, 5)
    expect(runs[5].x - runs[3].x).toBeCloseTo(2, 5)
    for (const [left, , width] of links) {
      expect(left).toBeCloseTo(50, 5)
      expect(width).toBeCloseTo(130, 5)
    }
  })

  it('does not add a trailing gap or divide by zero for a single character', async () => {
    const attrs = 'text-anchor="end" letter-spacing="6" textLength="80"'
    const { runs } = await render(
      text('A', 'text-anchor="end"') + text('A', attrs) + text('<tspan>A</tspan>', attrs)
    )
    for (const run of runs) {
      expect(Number.isFinite(run.spacing)).toBe(true)
      expect(run.x).toBeCloseTo(runs[0].x, 5)
    }
  })
})
