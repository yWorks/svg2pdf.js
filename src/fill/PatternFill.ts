import { Fill, FillData } from './Fill'
import { Context } from '../context/context'
import { parseTransform } from '../utils/transform'
import { getAttribute } from '../utils/node'
import { Pattern } from '../nodes/pattern'
import { Rect } from '../utils/geometry'
import { GraphicsNode } from '../nodes/graphicsnode'
import { Matrix } from 'jspdf'

export class PatternFill implements Fill {
  private readonly key: string
  private readonly pattern: Pattern

  constructor(key: string, pattern: Pattern) {
    this.key = key
    this.pattern = pattern
  }

  async getFillData(forNode: GraphicsNode, context: Context): Promise<FillData | undefined> {
    await context.refsHandler.getRendered(this.key, null, node =>
      (node as Pattern).apply(
        new Context(context.pdf, {
          refsHandler: context.refsHandler,
          textMeasure: context.textMeasure,
          styleSheets: context.styleSheets,
          viewport: context.viewport,
          svg2pdfParameters: context.svg2pdfParameters
        })
      )
    )

    const patternData: PatternData = {
      key: this.key,
      boundingBox: undefined,
      xStep: 0,
      yStep: 0,
      matrix: undefined
    }

    const patternX =
      parseFloat(getAttribute(this.pattern.element, context.styleSheets, 'x') || '0') || 0
    const patternY =
      parseFloat(getAttribute(this.pattern.element, context.styleSheets, 'y') || '0') || 0
    const patternWidth =
      parseFloat(getAttribute(this.pattern.element, context.styleSheets, 'width') || '0') || 0
    const patternHeight =
      parseFloat(getAttribute(this.pattern.element, context.styleSheets, 'height') || '0') || 0

    let bBox
    let patternUnitsMatrix = context.pdf.unitMatrix
    if (
      !this.pattern.element.hasAttribute('patternUnits') ||
      this.pattern.element.getAttribute('patternUnits')!.toLowerCase() === 'objectboundingbox'
    ) {
      bBox = forNode.getBoundingBox(context)
      patternUnitsMatrix = context.pdf.Matrix(
        1,
        0,
        0,
        1,
        bBox[0] + patternX * bBox[2],
        bBox[1] + patternY * bBox[3]
      )

      const width = patternWidth * bBox[2] || 0
      const height = patternHeight * bBox[3] || 0
      patternData.boundingBox = [0, 0, width, height]
      patternData.xStep = width
      patternData.yStep = height
    } else if (patternX || patternY) {
      patternUnitsMatrix = context.pdf.Matrix(1, 0, 0, 1, patternX, patternY)
    }

    let patternContentUnitsMatrix = context.pdf.unitMatrix
    if (
      this.pattern.element.hasAttribute('patternContentUnits') &&
      this.pattern.element.getAttribute('patternContentUnits')!.toLowerCase() ===
        'objectboundingbox'
    ) {
      if (!bBox) bBox = forNode.getBoundingBox(context)
      patternContentUnitsMatrix = context.pdf.Matrix(bBox[2], 0, 0, bBox[3], 0, 0)

      const baseWidth = patternData.boundingBox ? patternData.boundingBox[2] : patternWidth
      const baseHeight = patternData.boundingBox ? patternData.boundingBox[3] : patternHeight
      const width = baseWidth / bBox[2] || 0
      const height = baseHeight / bBox[3] || 0
      patternData.boundingBox = [0, 0, width, height]
      patternData.xStep = width
      patternData.yStep = height
    }

    let patternTransformMatrix = context.pdf.unitMatrix
    const patternTransform = getAttribute(
      this.pattern.element,
      context.styleSheets,
      'patternTransform',
      'transform'
    )
    if (patternTransform) {
      patternTransformMatrix = parseTransform(patternTransform, context)
    }

    let matrix = patternContentUnitsMatrix
    matrix = context.pdf.matrixMult(matrix, patternUnitsMatrix) // translate by
    matrix = context.pdf.matrixMult(matrix, patternTransformMatrix)
    matrix = context.pdf.matrixMult(matrix, context.transform)

    patternData.matrix = matrix

    return patternData
  }
}

interface PatternData {
  key: string
  boundingBox?: Rect
  xStep: number
  yStep: number
  matrix?: Matrix
}
