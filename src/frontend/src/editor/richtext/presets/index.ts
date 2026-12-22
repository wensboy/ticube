import { Highlight } from '@tiptap/extension-highlight'
import { StarterKit } from '@tiptap/starter-kit'
import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style'
import { TextAlign } from '@tiptap/extension-text-align'
import { Link } from '@tiptap/extension-link'
import type { Extensions } from '@tiptap/react'
import {
  answerExtensions,
  contentExtensions,
  i18nExtensions,
  mathematicsExtensions,
  remarkExtensions,
} from '@/editor/richtext/nodes'

/**
 * EditorPreset names an editing surface the product has, not a feature that uses it. The four areas a question is
 * made of share one document model and differ only in which menus they offer, which is what keeps the core here
 * single instead of four near copies.
 */
export type EditorPreset = 'reference' | 'stem' | 'response' | 'answer' | 'remark'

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
  // 备注: the question's own note, read-only with annotation marks only.
  remark: { bubble: true, slash: false },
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
  const prose: Extensions = [
    StarterKit.configure({
      // The writing area offers the whole heading ladder; the other surfaces keep the two levels their copy uses.
      heading: { levels: preset === 'response' ? [1, 2, 3, 4, 5, 6] : [2, 3] },
      // The link mark is declared below with the attribute that separates the two kinds, so StarterKit's is off.
      link: false,
      // On the answer surface the document ends with the answer node. A trailing paragraph would leave a line
      // editable below the frame the answer is drawn in, which is exactly where the boundary should be.
      ...(preset === 'response' ? { trailingNode: false } : {}),
    }),
    Highlight.configure({ multicolor: true }),
  ]

  /**
   * A link is either placed by the document or written by the reader.
   *
   * `static` records which: a link in reference material or a stem is part of the question, so it opens and nothing
   * else; a link the reader inserted can be edited and removed. Both are the same mark - the difference is a flag,
   * not a second node - which keeps the document portable and the toolbar's link button unchanged.
   */
  const linkMark = Link.extend({
    addAttributes() {
      return {
        ...this.parent?.(),
        static: {
          default: false,
          parseHTML: (element) => element.getAttribute('data-static') === 'true',
          renderHTML: (attributes) => (attributes.static ? { 'data-static': 'true' } : {}),
        },
      }
    },
  }).configure({
    openOnClick: false,
    autolink: false,
    HTMLAttributes: { rel: 'noopener noreferrer' },
  })

  prose.push(linkMark)

  // Formulas, pictures and charts belong wherever prose is written. The answer surface additionally carries the
  // answer nodes: the choice lists, the judgement atom, and the two writing areas.
  const content = [...prose, ...contentExtensions]

  // Size and colour are marks on the text, and the bubble menu offers them wherever prose is written, so every surface
  // carries them. The writing area additionally brings its answer nodes and the remark block.
  const styled = [...content, TextStyle, Color, FontSize, TextAlign.configure({ types: ['heading', 'paragraph'] })]

  if (preset === 'remark') {
    // The remark note only carries prose, formulas and translated text; the bubble menu still offers the marks.
    return [...prose, ...mathematicsExtensions, ...i18nExtensions, TextStyle, Color]
  }

  return preset === 'response' ? [...styled, ...answerExtensions, ...remarkExtensions] : styled
}
