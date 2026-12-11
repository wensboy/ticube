import { Image } from '@tiptap/extension-image'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { DynamicImageView } from '@/editor/richtext/nodes/image/DynamicImageView'

/**
 * DynamicImage is a picture the writer inserts while answering.
 *
 * It differs from StaticImage in who decides: the writer does. It is selectable so its own controls can appear - the
 * side it leans to and its width - and draggable so it can be moved within the document. What it shares with the
 * static one is the shape: a block that takes its own lines, never a float.
 *
 * The width is stored as a percentage of the column rather than in pixels, so the same answer looks right in a narrow
 * panel and in a wide one.
 */
export const DynamicImage = Image.extend({
  name: 'dynamicImage',
  // The writer put it here, so it can be selected (for its controls) and dragged (to move it).
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: 60,
        parseHTML: (element) => Number(element.getAttribute('data-width') ?? 60),
        renderHTML: (attributes) => ({ 'data-width': String(attributes.width ?? 60) }),
      },
      align: {
        default: 'center',
        parseHTML: (element) => element.getAttribute('data-align') ?? 'center',
        renderHTML: (attributes) => ({ 'data-align': String(attributes.align ?? 'center') }),
      },
      caption: {
        default: '',
        parseHTML: (element) => element.getAttribute('data-caption') ?? '',
        renderHTML: (attributes) =>
          attributes.caption ? { 'data-caption': attributes.caption } : {},
      },
      captionPosition: {
        default: 'below',
        parseHTML: (element) => element.getAttribute('data-caption-position') ?? 'below',
        renderHTML: (attributes) => ({
          'data-caption-position': String(attributes.captionPosition ?? 'below'),
        }),
      },
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(DynamicImageView)
  },
}).configure({
  inline: false,
  allowBase64: true,
})
