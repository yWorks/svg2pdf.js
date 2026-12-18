import { Context } from '../context/context'
import { TextChunk, TextRun } from '../textchunk'
import { defaultBoundingBox } from '../utils/bbox'
import { mapAlignmentBaseline, toPixels } from '../utils/misc'
import { getAttribute, nodeIs, svgNodeAndChildrenVisible } from '../utils/node'
import {
  consolidateSpaces,
  getTextRenderingMode,
  removeNewlines,
  replaceTabsBySpace,
  transformText,
  transformXmlSpace,
  trimLeft
} from '../utils/text'
import { GraphicsNode } from './graphicsnode'
import { multVecMatrix, Rect } from '../utils/geometry'
import { Matrix } from 'jspdf'
import { SvgNode } from './svgnode'
import { applyAttributes, parseAttributes } from '../applyparseattributes'

interface TrimInfo {
  prevText: string
  prevContext: Context
}

export class TextNode extends GraphicsNode {
  private boundingBox: number[] = []
  private processTSpans(
    textNode: SvgNode,
    node: Element,
    context: Context,
    textChunks: { type: 'x' | 'y' | ''; chunk: TextChunk }[],
    currentTextSegment: TextChunk,
    trimInfo: TrimInfo,
    pdfFontSize: number
  ): boolean {
    const shouldPreserve =
      context.attributeState.xmlSpace === 'preserve' || context.attributeState.whiteSpace === 'pre'
    let firstText = true,
      initialSpace = false

    for (let i = 0; i < node.childNodes.length; i++) {
      const childNode = node.childNodes[i] as Element
      if (!childNode.textContent) {
        continue
      }

      const textContent = childNode.textContent

      if (childNode.nodeName === '#text') {
        let trimmedText = removeNewlines(textContent)
        trimmedText = replaceTabsBySpace(trimmedText)

        if (!shouldPreserve) {
          trimmedText = consolidateSpaces(trimmedText)
          // If first text in tspan and starts with a space
          if (firstText && trimmedText.match(/^[ \t\r\n]/)) {
            initialSpace = true
          }
          // No longer the first text if we've found a letter
          if (trimmedText.match(/[^ \t\r\n]/)) {
            firstText = false
          }
          // Consolidate spaces across different children
          if (trimInfo.prevText.match(/[ \t\r\n]$/)) {
            trimmedText = trimLeft(trimmedText)
          }
        }

        const transformedText = transformText(node, trimmedText, context)
        currentTextSegment.add(node, transformedText, context)
        trimInfo.prevText = textContent
        trimInfo.prevContext = context
      } else if (nodeIs(childNode, 'title')) {
        // ignore <title> elements
      } else if (nodeIs(childNode, 'tspan')) {
        const tSpan = childNode

        const tSpanAbsX = tSpan.getAttribute('x')
        if (tSpanAbsX !== null) {
          const x = toPixels(tSpanAbsX, pdfFontSize)

          currentTextSegment = new TextChunk(
            this,
            getAttribute(tSpan, context.styleSheets, 'text-anchor') ||
              context.attributeState.textAnchor,
            x,
            0
          )
          textChunks.push({ type: 'y', chunk: currentTextSegment })
        }

        const tSpanAbsY = tSpan.getAttribute('y')
        if (tSpanAbsY !== null) {
          const y = toPixels(tSpanAbsY, pdfFontSize)

          currentTextSegment = new TextChunk(
            this,
            getAttribute(tSpan, context.styleSheets, 'text-anchor') ||
              context.attributeState.textAnchor,
            0,
            y
          )
          textChunks.push({ type: 'x', chunk: currentTextSegment })
        }

        const childContext = context.clone()
        parseAttributes(childContext, textNode, tSpan, pdfFontSize)

        this.processTSpans(
          textNode,
          tSpan,
          childContext,
          textChunks,
          currentTextSegment,
          trimInfo,
          pdfFontSize
        )
      }
    }

    return initialSpace
  }

  private layout(
    context: Context,
    pdfFontSize: number,
    visit: (run: TextRun, charSpace: number, span: boolean) => void
  ): void {
    let charSpace = 0
    // If string starts with XML whitespace then for charSpace calculations
    // need to treat it as if it contains one extra character
    let lengthAdjustment = 1

    const textX = toPixels(this.element.getAttribute('x'), pdfFontSize)
    const textY = toPixels(this.element.getAttribute('y'), pdfFontSize)

    const dx = toPixels(this.element.getAttribute('dx'), pdfFontSize)
    const dy = toPixels(this.element.getAttribute('dy'), pdfFontSize)

    const textLength = parseFloat(this.element.getAttribute('textLength') || '0')

    const visibility = context.attributeState.visibility
    // when there are no tspans draw the text directly
    const tSpanCount = this.element.childElementCount
    if (tSpanCount === 0) {
      const textContent = this.element.textContent || ''
      const trimmedText = transformXmlSpace(textContent, context.attributeState)
      const transformedText = transformText(this.element, trimmedText, context)
      const xOffset = context.textMeasure.getTextOffset(transformedText, context.attributeState)
      const width = context.textMeasure.measureTextWidth(transformedText, context.attributeState)

      if (textLength > 0) {
        const shouldPreserve =
          context.attributeState.xmlSpace === 'preserve' ||
          context.attributeState.whiteSpace === 'pre'
        if (!shouldPreserve && textContent.match(/^[ \t\r\n]/)) {
          lengthAdjustment = 0
        }
        charSpace = (textLength - width) / (transformedText.length - lengthAdjustment) || 0
      }

      if (visibility === 'visible') {
        visit(
          {
            element: this.element,
            context,
            text: transformedText,
            x: textX + dx - xOffset,
            y: textY + dy,
            width
          },
          charSpace,
          false
        )
      }
    } else {
      // otherwise loop over tspans and position each relative to the previous one
      const textChunks: { type: 'x' | 'y' | ''; chunk: TextChunk }[] = []
      const currentTextSegment = new TextChunk(
        this,
        context.attributeState.textAnchor,
        textX + dx,
        textY + dy
      )
      textChunks.push({ type: '', chunk: currentTextSegment })

      const initialSpace = this.processTSpans(
        this,
        this.element,
        context,
        textChunks,
        currentTextSegment,
        // Set prevText to ' ' so any spaces on left of <text> are trimmed
        { prevText: ' ', prevContext: context },
        pdfFontSize
      )

      lengthAdjustment = initialSpace ? 0 : 1

      // Right trim the chunks (if required)
      let trimRight = true
      for (let r = textChunks.length - 1; r >= 0; r--) {
        if (trimRight) {
          trimRight = textChunks[r].chunk.rightTrimText()
        }
      }

      if (textLength > 0) {
        // Calculate the total 'default' width of this text element
        let totalDefaultWidth = 0
        let totalLength = 0
        textChunks.forEach(({ chunk }) => {
          chunk.measureText(context)
          chunk.textMeasures.forEach(({ width, length }) => {
            totalDefaultWidth += width
            totalLength += length
          })
        })

        charSpace = (textLength - totalDefaultWidth) / (totalLength - lengthAdjustment)
      }

      // Put the textchunks
      textChunks.reduce(
        (lastPositions, { type, chunk }) => {
          if (type === 'x') {
            chunk.setX(lastPositions[0])
          } else if (type === 'y') {
            chunk.setY(lastPositions[1])
          }
          return chunk.layout(context, charSpace, run => visit(run, charSpace, true))
        },
        [0, 0]
      )
    }
  }

  protected async renderCore(context: Context): Promise<void> {
    context.pdf.saveGraphicsState()

    const pdfFontSize = context.pdf.getFontSize()
    this.layout(context, pdfFontSize, (run, charSpace, span) => {
      if (span) {
        context.pdf.saveGraphicsState()
        applyAttributes(run.context, context, run.element)
      }
      const textRenderingMode = getTextRenderingMode(run.context.attributeState)
      context.pdf.text(run.text, run.x, run.y, {
        baseline: mapAlignmentBaseline(run.context.attributeState.alignmentBaseline),
        angle: context.transform,
        renderingMode: textRenderingMode === 'fill' ? void 0 : textRenderingMode,
        charSpace: charSpace === 0 ? void 0 : charSpace
      })
      if (span) {
        context.pdf.restoreGraphicsState()
      } else {
        const textBottom = run.y + 0.1 * pdfFontSize
        this.boundingBox = [run.x, textBottom - pdfFontSize, run.width, pdfFontSize]
      }
    })

    context.pdf.restoreGraphicsState()
  }

  getReferenceBoundingBox(parentContext: Context): Rect {
    if (!this.isVisible(parentContext.attributeState.visibility !== 'hidden', parentContext)) {
      return [0, 0, 0, 0]
    }

    const context = this.createRenderContext(parentContext)
    // Match the font size applyAttributes will set before rendering the form.
    const pdfFontSize =
      context.attributeState.fontSize === parentContext.attributeState.fontSize
        ? context.pdf.getFontSize()
        : context.attributeState.fontSize * context.pdf.internal.scaleFactor

    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    this.layout(context, pdfFontSize, (run, charSpace) => {
      if (!run.text) {
        return
      }
      const fontSize = run.context.attributeState.fontSize
      const descent = fontSize * (context.pdf.getLineHeightFactor() - 1)
      const baseline = mapAlignmentBaseline(run.context.attributeState.alignmentBaseline)
      let y = run.y
      switch (baseline) {
        case 'bottom':
          y -= descent
          break
        case 'top':
          y += fontSize - descent
          break
        case 'hanging':
          y += fontSize - 2 * descent
          break
        case 'middle':
          y += fontSize / 2 - descent
          break
      }

      const spacing = (run.text.length - 1) * (charSpace || 0)
      const left = run.x + Math.min(0, spacing)
      const right = run.x + run.width + Math.max(0, spacing)
      // Use the glyph run's line box, then enclose it in the form's coordinate space.
      const top = y - fontSize
      const bottom = y + descent
      for (const corner of [
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom]
      ]) {
        const [x, y] = multVecMatrix(corner, context.transform)
        minX = Math.min(minX, x)
        minY = Math.min(minY, y)
        maxX = Math.max(maxX, x)
        maxY = Math.max(maxY, y)
      }
    })
    return Number.isFinite(minX) ? [minX, minY, maxX - minX, maxY - minY] : [0, 0, 0, 0]
  }

  isVisible(parentVisible: boolean, context: Context): boolean {
    return svgNodeAndChildrenVisible(this, parentVisible, context)
  }

  protected getBoundingBoxCore(context: Context): Rect {
    return this.boundingBox.length > 0
      ? this.boundingBox
      : defaultBoundingBox(this.element, context)
  }

  protected computeNodeTransformCore(context: Context): Matrix {
    return context.pdf.unitMatrix
  }
}
