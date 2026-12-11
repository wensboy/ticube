import { Image } from '@tiptap/extension-image'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { StaticImageView } from '@/editor/richtext/nodes/image/StaticImageView'

/** StaticImageLayout is where a figure sits, and whether the prose runs beside it. */
export type StaticImageLayout =
  | 'block-left'
  | 'block-center'
  | 'block-right'
  /** the picture floats left, so the text wraps on its right */
  | 'float-left'
  /** the picture floats right, so the text wraps on its left */
  | 'float-right'

/**
 * StaticImage is a picture the document places.
 *
 * Everything about it is data: the layout, the width it starts at, the caption and the side the caption sits on. It is
 * what reference material and answers carry, because a figure that belongs to the question should look the same
 * whenever the question is opened - not wherever the last reader dragged it.
 *
 * The node is not selectable, which is what keeps a press on a figure from turning it into an editable object.
 */
export const StaticImage = Image.extend({
  name: 'staticImage',
  // A figure is placed by the document, not picked up by a reader: no selection, no drag handle.
  selectable: false,
  draggable: false,

  addAttributes() {
    return {
      ...this.parent?.(),
      layout: {
        default: 'block-center',
        parseHTML: (element) => element.getAttribute('data-layout') ?? 'block-center',
        renderHTML: (attributes) => ({ 'data-layout': String(attributes.layout ?? 'block-center') }),
      },
      width: {
        default: 40,
        parseHTML: (element) => Number(element.getAttribute('data-width') ?? 40),
        renderHTML: (attributes) => ({ 'data-width': String(attributes.width ?? 40) }),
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
    return ReactNodeViewRenderer(StaticImageView)
  },
}).configure({
  inline: false,
  allowBase64: true,
})
