import { Context } from '../context/context'
import { getBoundingBoxByChildren } from '../utils/bbox'
import { NonRenderedNode } from './nonrenderednode'
import { getAttribute, svgNodeAndChildrenVisible } from '../utils/node'
import { Rect } from '../utils/geometry'
import { Matrix, TilingPattern } from 'jspdf'

export class Pattern extends NonRenderedNode {
  async apply(context: Context): Promise<void> {
    const id = this.element.getAttribute('id')
    if (!id) {
      return
    }

    // the transformations directly at the node are written to the pattern transformation matrix
    const width = parseFloat(getAttribute(this.element, context.styleSheets, 'width') || '0') || 0
    const height = parseFloat(getAttribute(this.element, context.styleSheets, 'height') || '0') || 0
    const pattern = new TilingPattern([0, 0, width, height], width, height)

    context.pdf.beginTilingPattern(pattern)
    // continue without transformation

    for (const child of this.children) {
      await child.render(
        new Context(context.pdf, {
          attributeState: context.attributeState,
          refsHandler: context.refsHandler,
          styleSheets: context.styleSheets,
          viewport: context.viewport,
          svg2pdfParameters: context.svg2pdfParameters,
          textMeasure: context.textMeasure
        })
      )
    }
    context.pdf.endTilingPattern(id, pattern)
  }

  protected getBoundingBoxCore(context: Context): Rect {
    return getBoundingBoxByChildren(context, this)
  }

  protected computeNodeTransformCore(context: Context): Matrix {
    return context.pdf.unitMatrix
  }

  isVisible(parentVisible: boolean, context: Context): boolean {
    return svgNodeAndChildrenVisible(this, parentVisible, context)
  }
}
