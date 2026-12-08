// Two kinds of picture, and the placeholder one of them is inserted as.
//
//   StaticImage   placed by the document: layout, width, caption. Not selectable, not draggable - a figure that belongs
//                 to the question looks the same every time it is opened.
//   DynamicImage  placed by the writer: selectable, draggable, with its own alignment and zoom controls.
//   ImageUpload   the placeholder the slash menu inserts; it becomes a DynamicImage once the file has been read.

import { DynamicImage } from '@/editor/nodes/image/dynamicImage'
import { ImageUpload } from '@/editor/nodes/image/imageUpload'
import { StaticImage } from '@/editor/nodes/image/staticImage'

export { DynamicImage } from '@/editor/nodes/image/dynamicImage'
export { DynamicImageView } from '@/editor/nodes/image/DynamicImageView'
export { ImageUpload } from '@/editor/nodes/image/imageUpload'
export { ImageUploadView } from '@/editor/nodes/image/ImageUploadView'
export { StaticImage, type StaticImageLayout } from '@/editor/nodes/image/staticImage'
export { StaticImageView } from '@/editor/nodes/image/StaticImageView'

/** imageExtensions carries both picture kinds and the placeholder. */
export const imageExtensions = [StaticImage, DynamicImage, ImageUpload]
