import { Image } from '@tiptap/extension-image'
import { ReactNodeViewRenderer } from '@tiptap/react'
import { ImageView } from '@/editor/nodes/image/ImageView'

/**
 * ContentImage is a picture inside the document.
 *
 * The official extension supplies the node and the attributes a picture already has - source, alt, title. Two more
 * describe how it sits on the page, which is what a reference panel needs and an image tag does not carry:
 *
 *   width            the share of the column the picture takes at rest, in percent
 *   align            left, centre or right when the picture has lines of its own. Ignored while it floats.
 *   wrap             none, left or right. Left and right float the picture so the prose runs beside it.
 *   caption          the label printed with the picture. A caption is part of the figure, so it moves and resizes with
 *                    it instead of living in the surrounding text.
 *   captionPosition  above or below the picture. A figure caption conventionally sits under the drawing; a legend that
 *                    has to be read before the picture goes above it.
 *
 * Base64 is allowed because an answer may carry a pasted picture, and a pasted picture has no URL to point at yet.
 */
export const ContentImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: 40,
        parseHTML: (element) => Number(element.getAttribute('data-width') ?? 40),
        renderHTML: (attributes) => ({ 'data-width': String(attributes.width ?? 40) }),
      },
      align: {
        default: 'center',
        parseHTML: (element) => element.getAttribute('data-align') ?? 'center',
        renderHTML: (attributes) => ({ 'data-align': String(attributes.align ?? 'center') }),
      },
      wrap: {
        default: 'none',
        parseHTML: (element) => element.getAttribute('data-wrap') ?? 'none',
        renderHTML: (attributes) => ({ 'data-wrap': String(attributes.wrap ?? 'none') }),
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
    return ReactNodeViewRenderer(ImageView)
  },
}).configure({
  inline: false,
  allowBase64: true,
})

/** imageExtensions carries the picture node. */
export const imageExtensions = [ContentImage]
