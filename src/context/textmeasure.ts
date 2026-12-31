import { AttributeState } from './attributestate'
import { svgNamespaceURI } from '../utils/constants'

type TextMeasureFunction = (
  text: string,
  fontFamily: string,
  fontSize: string,
  fontStyle: string,
  fontWeight: string
) => number

export class TextMeasure {
  private textMeasuringTextElement?: SVGTextElement
  private measureMethods: { [key: string]: TextMeasureFunction } = {}

  private static readonly testString =
    'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789!"$%&/()=?\'\\+*-_.:,;^}][{#~|<>'
  private static readonly epsilon = 0.1

  getTextOffset(width: number, textAnchor: string): number {
    switch (textAnchor) {
      case 'end':
        return width
      case 'middle':
        return width / 2
      default:
        return 0
    }
  }

  measureText(text: string, attributeState: AttributeState): { width: number; length: number } {
    if (text.length === 0) {
      return { width: 0, length: 0 }
    }

    const fontFamily = attributeState.fontFamily
    const measure = this.getMeasureFunction(fontFamily)

    const width = measure.call(
      this,
      text,
      attributeState.fontFamily,
      attributeState.fontSize + 'px',
      attributeState.fontStyle,
      attributeState.fontWeight
    )
    const length = Array.from(text).length
    return { width: width + (length - 1) * attributeState.letterSpacing, length }
  }

  private getMeasurementTextNode(): SVGTextElement {
    if (!this.textMeasuringTextElement) {
      this.textMeasuringTextElement = document.createElementNS(svgNamespaceURI, 'text')
      // A page-wide text rule must not apply the spacing a second time during measurement.
      this.textMeasuringTextElement.style.setProperty('letter-spacing', 'normal', 'important')

      const svg = document.createElementNS(svgNamespaceURI, 'svg')
      svg.appendChild(this.textMeasuringTextElement)

      svg.style.setProperty('position', 'absolute')
      svg.style.setProperty('visibility', 'hidden')
      document.body.appendChild(svg)
    }

    return this.textMeasuringTextElement
  }

  private canvasTextMeasure(
    text: string,
    fontFamily: string,
    fontSize: string,
    fontStyle: string,
    fontWeight: string
  ): number {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')

    if (context != null) {
      context.font = [fontStyle, fontWeight, fontSize, fontFamily].join(' ')
      return context.measureText(text).width
    }

    return 0
  }

  private svgTextMeasure(
    text: string,
    fontFamily: string,
    fontSize: string,
    fontStyle: string,
    fontWeight: string,
    measurementTextNode: SVGTextElement = this.getMeasurementTextNode()
  ): number {
    const textNode = measurementTextNode
    textNode.setAttribute('font-family', fontFamily)
    textNode.setAttribute('font-size', fontSize)
    textNode.setAttribute('font-style', fontStyle)
    textNode.setAttribute('font-weight', fontWeight)
    textNode.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
    textNode.textContent = text

    return textNode.getBBox().width
  }

  /**
   * Canvas text measuring is a lot faster than svg measuring. However, it is inaccurate for some fonts. So test each
   * font once and decide if canvas is accurate enough.
   */
  private getMeasureFunction(fontFamily: string): TextMeasureFunction {
    let method = this.measureMethods[fontFamily]
    if (!method) {
      const fontSize = '16px'
      const fontStyle = 'normal'
      const fontWeight = 'normal'
      const canvasWidth = this.canvasTextMeasure(
        TextMeasure.testString,
        fontFamily,
        fontSize,
        fontStyle,
        fontWeight
      )
      const svgWidth = this.svgTextMeasure(
        TextMeasure.testString,
        fontFamily,
        fontSize,
        fontStyle,
        fontWeight
      )

      method =
        Math.abs(canvasWidth - svgWidth) < TextMeasure.epsilon
          ? this.canvasTextMeasure
          : this.svgTextMeasure

      this.measureMethods[fontFamily] = method
    }

    return method
  }

  cleanupTextMeasuring(): void {
    if (this.textMeasuringTextElement) {
      const parentNode = this.textMeasuringTextElement.parentNode
      if (parentNode) {
        document.body.removeChild(parentNode)
      }
      this.textMeasuringTextElement = undefined
    }
  }
}
