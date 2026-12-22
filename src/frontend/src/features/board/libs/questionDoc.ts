import type { JSONContent } from '@tiptap/react'
import type { BoardQuestion } from '@/features/board/models/question'

/**
 * docFromText wraps plain text into a Tiptap document with one paragraph.
 *
 * The mock carries the reference material as a string because that is how it reads in a fixture; the editor works on
 * documents. Lines separated by a blank line become their own paragraph, so a fixture can still show structure.
 */
export function docFromText(text: string, translations?: Record<string, string>): JSONContent {
  const lines = text
    .split(/\n{2,}/)
    .map((line) => line.trim())
    .filter(Boolean)

  // Every language is split the same way, so paragraph n of one language is the translation of paragraph n of another.
  // A language that runs short leaves the remaining paragraphs untranslated rather than misaligned.
  const translated = Object.entries(translations ?? {}).map(([lang, value]) => ({
    lang,
    lines: value
      .split(/\n{2,}/)
      .map((line) => line.trim())
      .filter(Boolean),
  }))

  const content = lines.map((line, index) => {
    const variants = translated
      .filter((entry) => entry.lines[index])
      .map((entry) => ({
        type: 'i18nParagraph',
        attrs: { lang: entry.lang },
        content: [{ type: 'text', text: entry.lines[index] }],
      }))
    if (variants.length === 0) {
      return { type: 'paragraph', content: [{ type: 'text', text: line }] }
    }
    return {
      type: 'i18nGroup',
      content: [
        { type: 'i18nParagraph', attrs: { lang: 'en-US' }, content: [{ type: 'text', text: line }] },
        ...variants,
      ],
    }
  })

  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  }
}

/**
 * docFromReference is the reference panel's document: the fixture's prose, then one of each content node in the order
 * the panel is meant to be read in - formula, pictures, charts - each in every placement it supports.
 *
 * The extra blocks are mock scaffolding. They exist so the three content nodes can be seen rendering on every question,
 * and they go away as soon as real reference material arrives.
 */
export function docFromReference(question: BoardQuestion): JSONContent {
  // The reference material is prose and nothing else: what the question gives the reader to work from, written once
  // per language. Anything else a document can hold - a figure, a formula, a chart - belongs to a question that needs
  // it, not to a demo of what the editor can draw.
  return docFromText(question.preceding, question.precedingI18n)
}

/**
 * docFromAnswer is the answer the question supplies, shown in the answer panel when the reader asks for it.
 *
 * A written answer is not a copy of the reader's work: it is the text the question was built around, so it is a
 * document of its own - paragraphs, a formula, a figure - rendered by the same editor as everything else.
 */
export function docFromAnswer(question: BoardQuestion): JSONContent {
  if (question.questionType === 'program') {
    return {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'The task queue drains between the current task and the next frame, so a timer with no delay still runs after the paint that was already scheduled:',
            },
          ],
        },
        {
          type: 'codeBlock',
          attrs: { language: 'javascript' },
          content: [
            {
              type: 'text',
              text: 'setTimeout(() => render(state), 0)\n// render runs after the frame that is already scheduled',
            },
          ],
        },
      ],
    }
  }

  return {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'The work is queued as a task, and tasks run to completion before the browser paints. A zero millisecond timer therefore does not run "now"; it runs once the current task has finished and the frame it belongs to has been drawn.',
          },
        ],
      },
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'The cost of a lookup is ' },
          { type: 'inlineMath', attrs: { latex: 'O(1)', static: true } },
          { type: 'text', text: ' on average, and the whole pass is ' },
          { type: 'inlineMath', attrs: { latex: 'O(n \\log n)', static: true } },
          { type: 'text', text: ' once the queue is drained in order.' },
        ],
      },
      {
        type: 'blockMath',
        attrs: { latex: '\\sum_{i=1}^{n} \\log i = \\Theta(n \\log n)', static: true },
      },
    ],
  }
}

/**
 * docFromFollowing builds the 下文 document for a question, and the shape depends on its type: a list of editable
 * options for the two choice kinds, a bare answer node for a judgement.
 *
 * The fixture writes an option the way a textbook does - "A. the text" - while the document keeps the letter as an
 * attribute of the item and the text as its content. Parsing it here keeps the mock readable and the document
 * structural.
 */
/**
 * optionTranslations stands in for the translations the question bank carries for its options.
 *
 * The document holds one paragraph per language, so an option reads in the language the panel was set to - and the
 * verdict colours follow the same row, which is what makes checking an answer testable in either language.
 */
const optionTranslations: Record<string, string> = {
  'The remaining three nodes can still elect a leader and accept writes.':
    '剩余三个节点仍能选出 leader 并接受写入.',
  'No leader can be elected until one follower returns.':
    '在一个 follower 恢复之前无法选出 leader.',
  'The leader keeps accepting writes but cannot commit them.':
    'leader 仍接受写入, 但无法提交.',
  'The cluster splits into two independent leaders.':
    '集群分裂成两个各自独立的 leader.',
  'The index stores only the leading column.':
    '该索引只存储首列.',
  'The index is ordered by a first, so b is unordered across different a values.':
    '索引先按 a 排序, 因此在不同的 a 值之间 b 是无序的.',
  'The planner refuses to use an index without a primary key.':
    '没有主键时, 查询规划器拒绝使用索引.',
  'Both queries use the index; the second one is simply slower.':
    '两个查询都用到了索引, 只是第二个更慢.',
  'Breadth first search from any node.':
    '从任意节点开始的广度优先搜索.',
  'Depth first search with a post order reverse.':
    '深度优先搜索, 取后序的逆序.',
  'Dijkstra with unit weights.':
    '把权重都当作 1 的 Dijkstra.',
  'Union find over all edges.':
    '对所有边做并查集.',
  'The sender fragments, the router reassembles.':
    '发送端分片, 路由器重组.',
  'The router fragments, the receiver reassembles.':
    '路由器分片, 接收端重组.',
  'Only the sender ever fragments and reassembles.':
    '只有发送端既分片又重组.',
  'Fragmentation is forbidden in IPv6 and the packet is dropped silently.':
    'IPv6 禁止分片, 数据包被静默丢弃.',
  True: '正确',
  False: '错误',
}

/** optionBlock is one option's text, written once per language. */
function optionBlock(text: string, translated?: string): JSONContent {
  const en = { type: 'i18nParagraph', attrs: { lang: 'en-US' }, content: [{ type: 'text', text }] }
  translated = translated ?? optionTranslations[text]
  if (!translated) {
    return { type: 'i18nGroup', content: [en] }
  }
  return {
    type: 'i18nGroup',
    content: [en, { type: 'i18nParagraph', attrs: { lang: 'zh-CN' }, content: [{ type: 'text', text: translated }] }],
  }
}

function buildFollowingDoc(question: BoardQuestion): JSONContent {
  if (question.questionType === 'judgement.choice') {
    // Two answers, both unmarked: which one is correct is business data, so the document only holds the options the
    // reader sees.
    return {
      type: 'doc',
      content: [
        {
          type: 'judgementList',
          content: ['True', 'False'].map((answer, index) => ({
            type: 'judgementItem',
            attrs: { label: String.fromCharCode(65 + index), selected: false },
            content: [optionBlock(answer)],
          })),
        },
      ],
    }
  }

  if (question.questionType === 'descriptive') {
    return {
      type: 'doc',
      content: [{ type: 'descriptiveInput', content: [{ type: 'paragraph' }] }],
    }
  }

  if (question.questionType === 'program') {
    return {
      type: 'doc',
      content: [
        {
          type: 'programAnswer',
          content: [{ type: 'codeBlock', attrs: { language: null }, content: [] }],
        },
      ],
    }
  }

  const list = question.questionType === 'multiple.choice' ? 'multipleChoiceList' : 'singleChoiceList'
  const item = question.questionType === 'multiple.choice' ? 'multipleChoiceItem' : 'singleChoiceItem'

  return {
    type: 'doc',
    content: [
      {
        type: list,
        content: question.following.map((option, index) => {
          const match = /^([A-Z])\.\s*(.*)$/.exec(option)
          return {
            type: item,
            attrs: {
              label: match?.[1] ?? String.fromCharCode(65 + index),
              selected: false,
            },
            content: [optionBlock(match?.[2] ?? option, question.followingI18n?.['zh-CN']?.[index])],
          }
        }),
      },
    ],
  }
}

/**
 * docFromFollowing builds the following document, with the question's remark as a top-level remark node when it has
 * one. The board splits that node out of the answer editor and renders it in the remark area on demand.
 */
export function docFromFollowing(question: BoardQuestion): JSONContent {
  const doc = buildFollowingDoc(question)
  const remark = question.remark.trim()
  if (!remark) {
    return doc
  }
  const remarkDoc = docFromText(remark)
  return {
    ...doc,
    content: [
      { type: 'remark', content: remarkDoc.content ?? [] },
      ...(doc.content ?? []),
    ],
  }
}
