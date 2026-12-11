import { mergeAttributes, Node, ReactNodeViewRenderer } from '@tiptap/react'
import { ImageUploadView } from '@/editor/richtext/nodes/image/ImageUploadView'

/**
 * ImageUpload is the placeholder a picture is inserted as.
 *
 * It is an atom with no attributes: everything it shows is view state - the drop zone, the progress, the cancel - and
 * the only lasting effect is the image node it replaces once the file has been read. Keeping the placeholder in the
 * document means the picture lands exactly where the writer put it, rather than wherever the dialog that asked for the
 * file happened to be.
 */
export const ImageUpload = Node.create({
  name: 'imageUpload',
  group: 'block',
  atom: true,
  selectable: true,

  parseHTML() {
    return [{ tag: 'div[data-image-upload]' }]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-image-upload': '' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(ImageUploadView)
  },
})
