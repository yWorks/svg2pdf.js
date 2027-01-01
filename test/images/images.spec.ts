import { describe, it, expect, vi, afterEach } from 'vitest'
import { svg2pdf } from '../../src/svg2pdf'
import jsPDF from 'jspdf'
import { loadSvg } from '../utils/loadSvg'
import { ImageNode } from '../../src/nodes/image'

describe('images', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('image-aspect-ratio', async () => {
    const { svgElement, width, height } = await loadSvg('/test/images/image-aspect-ratio.svg')
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./image-aspect-ratio.pdf')
  })

  it('image-data-urls-base64-spaces', async () => {
    const { svgElement, width, height } = await loadSvg(
      '/test/images/image-data-urls-base64-spaces.svg'
    )
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot(
      './image-data-urls-base64-spaces.pdf'
    )
  })

  it('image-svg-urls', async () => {
    const { svgElement, width, height } = await loadSvg('/test/images/image-svg-urls.svg')
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./image-svg-urls.pdf')
  })

  it('remote-images', async () => {
    const { svgElement, width, height } = await loadSvg('/test/images/remote-images.svg')
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./remote-images.pdf')
  })

  it('transparent-pngs', async () => {
    const { svgElement, width, height } = await loadSvg('/test/images/transparent-pngs.svg')
    const pdf = new jsPDF(width > height ? 'l' : 'p', 'pt', [width, height])
    await svg2pdf(svgElement, pdf, { loadExternalStyleSheets: true })
    await expect(pdf.output('arraybuffer')).toMatchPdfSnapshot('./transparent-pngs.pdf')
  })

  it('does not load images when disabled', async () => {
    const fetchImageData = vi.spyOn(ImageNode, 'fetchImageData')
    const svgElement = createSvg('data:image/png;base64,AAAA')

    await svg2pdf(svgElement, createPdf(), { loadImages: false })

    expect(fetchImageData).not.toHaveBeenCalled()
  })

  it('loads only raw hrefs matching the image URL expression', async () => {
    const fetchImageData = vi
      .spyOn(ImageNode, 'fetchImageData')
      .mockResolvedValue({ data: '', format: 'png' })
    const svgElement = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/png;base64,AAAA" /><image href="other.png" /></svg>',
      'image/svg+xml'
    ).documentElement as unknown as SVGElement

    await svg2pdf(svgElement, createPdf(), { loadImages: /^data:/ })

    expect(fetchImageData).toHaveBeenCalledTimes(1)
    expect(fetchImageData).toHaveBeenCalledWith('data:image/png;base64,AAAA')
  })

  it.each([404, 500])('rejects fetching an image that answers with HTTP %i', async status => {
    stubXhr(status)

    await expect(ImageNode.fetchImage('http://example.com/missing.png')).rejects.toThrow(
      `Error ${status}`
    )
  })

  it('rejects instead of hanging when an external image answers with an HTTP error', async () => {
    stubXhr(404)
    const svgElement = createSvg('http://example.com/missing.png')

    await expect(svg2pdf(svgElement, createPdf())).rejects.toThrow('Error 404')
  })

  it.each([
    ['zero size', '<image href="http://example.com/missing.png" width="0" height="0" />'],
    [
      'inside defs',
      '<defs><image href="http://example.com/missing.png" width="10" height="10" /></defs>'
    ]
  ])(
    'does not leave an unhandled rejection for an unrendered failing image (%s)',
    async (_name, inner) => {
      stubXhr(404)
      const svgElement = new DOMParser().parseFromString(
        `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">${inner}</svg>`,
        'image/svg+xml'
      ).documentElement as unknown as SVGElement
      const unhandled: unknown[] = []
      const listener = (event: PromiseRejectionEvent): void => {
        event.preventDefault()
        unhandled.push(event.reason)
      }
      window.addEventListener('unhandledrejection', listener)
      try {
        await svg2pdf(svgElement, createPdf())
        await new Promise(resolve => setTimeout(resolve, 50))
      } finally {
        window.removeEventListener('unhandledrejection', listener)
      }
      expect(unhandled).toEqual([])
    }
  )
})

function stubXhr(status: number): void {
  class FakeXhr {
    status = status
    response = new ArrayBuffer(0)
    responseType = ''
    onload: (() => void) | null = null
    open(): void {}
    send(): void {
      setTimeout(() => this.onload?.(), 0)
    }
  }
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
}

function createSvg(imageHref: string): SVGElement {
  return new DOMParser().parseFromString(
    `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><image href="${imageHref}" width="100" height="100" /></svg>`,
    'image/svg+xml'
  ).documentElement as unknown as SVGElement
}

function createPdf(): jsPDF {
  return new jsPDF('p', 'pt', [100, 100])
}
