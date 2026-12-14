import type { JSONContent } from '@tiptap/react'

/**
 * Translations are chosen by the reader, so they are applied to a copy of the document rather than kept in it.
 *
 * A group holds one variant per language. Selecting a language replaces the group with the variant that language asks
 * for, so the editor is handed a document with no groups and no hidden blocks in it: the caret, undo, joining and every
 * block command work on an ordinary paragraph. The copy is merged back on the way out, so an edit never costs the other
 * languages.
 *
 * Both functions are pure and structural. They are also deliberately ordinal: the n-th group of the original is the
 * n-th variant of the copy, so an edit somewhere else in the document cannot pair the two up wrongly.
 */

/** isVariant answers whether a node is one language of something translated. */
function isVariant(node: JSONContent | undefined): boolean {
  return node?.type === 'i18nParagraph' || node?.type === 'i18nText'
}

/** langOf answers the language tag of a node, or an empty string when it carries none. */
function langOf(node: JSONContent | undefined): string {
  return String((node?.attrs as { lang?: string } | undefined)?.lang ?? '')
}

/** groupsOf lists the translation groups of a document, in the order they appear. */
function groupsOf(doc: JSONContent): JSONContent[] {
  const groups: JSONContent[] = []
  const visit = (node: JSONContent) => {
    if (node.type === 'i18nGroup') {
      groups.push(node)
      return
    }
    node.content?.forEach(visit)
  }
  visit(doc)
  return groups
}

/**
 * choose answers which variant of a group a reader of `lang` should see.
 *
 * A group with no variant in that language falls back to the one written in the group's own language, and then to the
 * first: a document never loses its text to a language nobody wrote.
 */
function choose(group: JSONContent, lang: string): JSONContent | undefined {
  const variants = group.content ?? []
  return (
    variants.find((variant) => langOf(variant) === lang) ??
    variants.find((variant) => langOf(variant) === langOf(group)) ??
    variants[0]
  )
}

/** selectLanguage returns a copy of the document with every group replaced by the variant `lang` asks for. */
export function selectLanguage(doc: JSONContent, lang: string): JSONContent {
  const walk = (node: JSONContent): JSONContent => {
    if (node.type === 'i18nGroup') {
      const variant = choose(node, lang)
      return variant ? walk(variant) : node
    }
    const content = node.content?.map(walk)
    return content ? { ...node, content } : { ...node }
  }
  return walk(doc)
}

/**
 * mergeLanguages puts an edited copy back into the document it came from.
 *
 * The copy holds one variant per group; the original holds all of them. The edited variant replaces the one of its own
 * language in the group it came from, and the other languages are carried over untouched.
 */
export function mergeLanguages(
  edited: JSONContent,
  original: JSONContent,
  lang: string,
): JSONContent {
  const groups = groupsOf(original)
  let next = 0

  const walk = (node: JSONContent): JSONContent => {
    if (isVariant(node)) {
      const group = groups[next]
      next += 1
      // A variant with no group behind it was added in this edit, or the group it belonged to was deleted and the
      // deletion undone. It still leaves in a group of its own: a document where a variant stands bare has no wrapper
      // left to choose between, and the language switch quietly stops working.
      if (!group?.content) {
        return { type: 'i18nGroup', content: [node] }
      }
      const kept = group.content.filter((variant) => langOf(variant) !== lang)
      const at = group.content.findIndex((variant) => langOf(variant) === lang)
      const insert = at >= 0 ? at : kept.length
      return {
        ...group,
        content: [...kept.slice(0, insert), node, ...kept.slice(insert)],
      }
    }
    const content = node.content?.map(walk)
    return content ? { ...node, content } : { ...node }
  }

  return walk(edited)
}
