import type { JSONContent } from '@tiptap/react'

/** remarkNodeOf returns the top-level remark node of a following document, or null when it carries none. */
export function remarkNodeOf(doc: JSONContent | null | undefined): JSONContent | null {
  return doc?.content?.find((node) => node.type === 'remark') ?? null
}

/** withoutRemark returns a copy of the document with its remark node removed. */
export function withoutRemark(doc: JSONContent): JSONContent {
  if (!doc.content?.some((node) => node.type === 'remark')) {
    return doc
  }
  return { ...doc, content: doc.content.filter((node) => node.type !== 'remark') }
}

/** withRemark puts the remark node back into a following document, replacing an existing one in place. */
export function withRemark(doc: JSONContent, remark: JSONContent | null): JSONContent {
  const content = doc.content ?? []
  const index = content.findIndex((node) => node.type === 'remark')
  if (!remark) {
    return index >= 0 ? { ...doc, content: content.filter((node) => node.type !== 'remark') } : doc
  }
  if (index >= 0) {
    const next = [...content]
    next[index] = remark
    return { ...doc, content: next }
  }
  return { ...doc, content: [remark, ...content] }
}

/** remarkContentDoc wraps a remark node's children as the document its editor renders. */
export function remarkContentDoc(remark: JSONContent | null): JSONContent | null {
  const content = remark?.content ?? []
  if (content.length === 0) {
    return null
  }
  return { type: 'doc', content }
}
