import { describe, expect, it, vi } from 'vitest'
import jsPDF from 'jspdf'
import { svg2pdf } from '../../src/svg2pdf'

async function render(contents: string): Promise<{ [text: string]: [number, number] }> {
  const svg = new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200" font-family="courier">${contents}</svg>`,
    'image/svg+xml'
  ).documentElement
  const pdf = new jsPDF('l', 'pt', [400, 200])
  const textSpy = vi.spyOn(pdf, 'text')
  document.body.appendChild(svg)
  try {
    await svg2pdf(svg, pdf)
  } finally {
    svg.remove()
  }
  return Object.fromEntries(textSpy.mock.calls.map(([text, x, y]) => [text, [x, y]]))
}

describe('text after a nested tspan with an absolute position', () => {
  it('continues at the position of the nested tspan', async () => {
    const { b, c, d } = await render(
      '<text x="20" y="40"><tspan>a<tspan x="100" y="80">b</tspan>c</tspan>d</text>'
    )
    const advance = c[0] - b[0]
    expect(b).toEqual([100, 80])
    expect(c).toEqual([expect.closeTo(100 + advance), 80])
    expect(d).toEqual([expect.closeTo(100 + 2 * advance), 80])
  })

  it('draws the text over its outline', async () => {
    const { outline, label } = await render(
      '<text x="20" y="40"><tspan stroke="red">outline<tspan x="20" y="40">\u200b</tspan></tspan>label</text>'
    )
    expect(outline).toEqual([20, 40])
    expect(label).toEqual([20, 40])
  })

  it('aligns the text together with the nested tspan', async () => {
    const { b, c } = await render(
      '<text x="200" y="40" text-anchor="end"><tspan>a<tspan x="200" y="80">b</tspan></tspan>c</text>'
    )
    const advance = c[0] - b[0]
    expect(b).toEqual([expect.closeTo(200 - 2 * advance), 80])
    expect(c).toEqual([expect.closeTo(200 - advance), 80])
  })

  it('does not apply the dx and dy of the outer tspan again', async () => {
    const { a, b, c } = await render(
      '<text x="20" y="40"><tspan dx="30" dy="10">a<tspan x="100" y="80">b</tspan>c</tspan></text>'
    )
    expect(a).toEqual([50, 50])
    expect(b).toEqual([100, 80])
    expect(c[0]).toBeLessThan(130)
    expect(c[1]).toBe(80)
  })
})
