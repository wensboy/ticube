import { Highlight } from '@tiptap/extension-highlight'
import { StarterKit } from '@tiptap/starter-kit'
import type { Extensions } from '@tiptap/react'
import { answerExtensions, contentExtensions } from '@/editor/nodes'

/**
 * EditorPreset names an editing surface the product has, not a feature that uses it. The four areas a question is
 * made of share one document model and differ only in which menus they offer, which is what keeps the core here
 * single instead of four near copies.
 */
export type EditorPreset = 'reference' | 'stem' | 'response' | 'answer'

/** PresetMenus says which menus an area mounts. */
export type PresetMenus = {
  /** bubble is the selection menu: bold, italic, highlight, plus whatever the area injects. */
  bubble: boolean
  /** slash is the "/" command palette; areas that only hold prose do not need it. */
  slash: boolean
}

const presetMenus: Record<EditorPreset, PresetMenus> = {
  // 题参考: reference material, marks and annotations - the widest surface.
  reference: { bubble: true, slash: true },
  // 题干: the stem, where the only need is emphasising a phrase.
  stem: { bubble: true, slash: false },
  // 作答区域: options, blanks and working, so it inserts blocks as well.
  response: { bubble: true, slash: true },
  // 答案与解析: prose that explains, no block insertion.
  answer: { bubble: true, slash: false },
}

/** menusFor answers which menus an area mounts. */
export function menusFor(preset: EditorPreset): PresetMenus {
  return presetMenus[preset]
}

/**
 * extensionsFor builds the schema for one editor instance.
 *
 * The instances are created per call rather than shared: an extension carries per editor state, and handing the same
 * objects to two editors is how cross talk starts.
 */
export function extensionsFor(preset: EditorPreset): Extensions {
  const prose = [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      // Links are inserted by the feature that needs them, not by default: a stray paste should not create one.
      link: false,
      // On the answer surface the document ends with the answer node. A trailing paragraph would leave a line
      // editable below the frame the answer is drawn in, which is exactly where the boundary should be.
      ...(preset === 'response' ? { trailingNode: false } : {}),
    }),
    Highlight.configure({ multicolor: true }),
  ]

  // Formulas, pictures and charts belong wherever prose is written. The answer surface additionally carries the
  // answer nodes: the choice lists, the judgement atom, and the two writing areas.
  const content = [...prose, ...contentExtensions]

  return preset === 'response' ? [...content, ...answerExtensions] : content
}
