import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import { DataChartView } from '@/editor/richtext/nodes/chart/DataChartView'

/**
 * DataChart is a chart of values.
 *
 * It is an atom: the drawing comes from the attributes and there is no prose inside it to edit. The attributes say
 * what to draw and how it sits on the page:
 *
 *   values   the series, one number per point
 *   kind     how the series is drawn: bars or a line
 *   caption  the figure caption printed under the drawing
 *   align    left, centre or right. A chart is never drawn full width: it is a figure that sits in the column, so the
 *            only placement question is which side it leans to.
 */
export const DataChart = Node.create({
  name: 'dataChart',
  group: 'block',
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      caption: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-caption') ?? '',
        renderHTML: (attributes) =>
          attributes.caption ? { 'data-caption': attributes.caption } : {},
      },
      values: {
        default: [],
        parseHTML: (element) => JSON.parse(element.getAttribute('data-values') ?? '[]'),
        renderHTML: (attributes) => ({ 'data-values': JSON.stringify(attributes.values ?? []) }),
      },
      kind: {
        default: 'bar',
        parseHTML: (element) => element.getAttribute('data-kind') ?? 'bar',
        renderHTML: (attributes) => ({ 'data-kind': attributes.kind ?? 'bar' }),
      },
      align: {
        default: 'center',
        parseHTML: (element) => element.getAttribute('data-align') ?? 'center',
        renderHTML: (attributes) => ({ 'data-align': attributes.align ?? 'center' }),
      },
    }
  },

  parseHTML() {
    return [{ tag: 'div[data-chart]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-chart': '' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(DataChartView)
  },
})

/** chartExtensions carries the data chart. A mermaid node for structural diagrams belongs beside it once the diagram
 * renderer is part of the build. */
export const chartExtensions = [DataChart]
