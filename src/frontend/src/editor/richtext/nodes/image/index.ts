// Two kinds of picture, and the placeholder one of them is inserted as.
//
//   StaticImage   placed by the document: layout, width, caption. Not selectable, not draggable - a figure that belongs
//                 to the question looks the same every time it is opened.
//   DynamicImage  placed by the writer: selectable, draggable, with its own alignment and zoom controls.
//   ImageUpload   the placeholder the slash menu inserts; it becomes a DynamicImage once the file has been read.

import { DynamicImage } from '@/editor/richtext/nodes/image/dynamicImage'
import { ImageUpload } from '@/editor/richtext/nodes/image/imageUpload'
import { StaticImage } from '@/editor/richtext/nodes/image/staticImage'

export { DynamicImage } from '@/editor/richtext/nodes/image/dynamicImage'
export { DynamicImageView } from '@/editor/richtext/nodes/image/DynamicImageView'
export { ImageUpload } from '@/editor/richtext/nodes/image/imageUpload'
export { ImageUploadView } from '@/editor/richtext/nodes/image/ImageUploadView'
export { StaticImage, type StaticImageLayout } from '@/editor/richtext/nodes/image/staticImage'
export { StaticImageView } from '@/editor/richtext/nodes/image/StaticImageView'

/** imageExtensions carries both picture kinds and the placeholder. */
export const imageExtensions = [StaticImage, DynamicImage, ImageUpload]
