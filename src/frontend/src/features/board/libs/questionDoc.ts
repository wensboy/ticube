import type { JSONContent } from '@tiptap/react'
import type { BoardQuestion } from '@/features/board/models/question'

/**
 * docFromText wraps plain text into a Tiptap document with one paragraph.
 *
 * The mock carries the reference material as a string because that is how it reads in a fixture; the editor works on
 * documents. Lines separated by a blank line become their own paragraph, so a fixture can still show structure.
 */
export function docFromText(text: string): JSONContent {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => ({ type: 'paragraph', content: [{ type: 'text', text: line }] }))

  return {
    type: 'doc',
    content: paragraphs.length > 0 ? paragraphs : [{ type: 'paragraph' }],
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
  const base = docFromText(question.preceding)

  // A typed separator between demos: each node gets a band of its own, so a float can never make the next demo look
  // wrong. Plain text rather than a rule node - it is a divider a person would write, and it stays selectable.
  const rule = { type: 'paragraph', content: [{ type: 'text', text: '---' }] }

  return {
    type: 'doc',
    content: [
      // 普通文本
      ...(base.content ?? []),
      rule,
      // 双语文段落: one group, one paragraph per language, and the reader's language decides which one is drawn
      {
        type: 'i18nGroup',
        content: [
          {
            type: 'i18nParagraph',
            attrs: { lang: 'en-US' },
            content: [
              {
                type: 'text',
                text: 'A translation lives in the document, not in the interface: this paragraph is written twice, and the reader is shown the one their language asks for.',
              },
            ],
          },
          {
            type: 'i18nParagraph',
            attrs: { lang: 'zh-CN' },
            content: [
              {
                type: 'text',
                text: '译文保存在文档里, 而不是界面里: 这一段写了两遍, 读者看到的是自己语言的那一遍.',
              },
            ],
          },
        ],
      },
      // 静态链接: placed by the document, so it opens and nothing else
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'See the ' },
          {
            type: 'text',
            text: 'specification',
            marks: [{ type: 'link', attrs: { href: 'https://tiptap.dev/docs/editor', static: true } }],
          },
          { type: 'text', text: ' for the detail.' },
        ],
      },
      rule,
      // 行内数学公式
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Inline: ' },
          { type: 'inlineMath', attrs: { latex: 'O(n \\log n)', static: true } },
          { type: 'text', text: ' reads inside the sentence, unlike the block below.' },
        ],
      },
      rule,
      // 块数学公式
      {
        type: 'blockMath',
        attrs: { latex: '\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}', static: true },
      },
      rule,
      // 左对齐图像: a block that starts at the left edge
      {
        type: 'staticImage',
        attrs: {
          src: '/logo.png',
          alt: 'ticube',
          title: null,
          width: 40,
          layout: 'block-left',
          caption: 'Figure 1. Block, left',
          captionPosition: 'below',
        },
      },
      rule,
      // 中对齐图像: caption above
      {
        type: 'staticImage',
        attrs: {
          src: '/logo.png',
          alt: 'ticube',
          title: null,
          width: 40,
          layout: 'block-center',
          caption: 'Figure 2. Block, centred, caption above',
          captionPosition: 'above',
        },
      },
      rule,
      // 右对齐图像: a block that ends at the right edge, not a float
      {
        type: 'staticImage',
        attrs: {
          src: '/logo.png',
          alt: 'ticube',
          title: null,
          width: 40,
          layout: 'block-right',
          caption: 'Figure 3. Block, right',
          captionPosition: 'below',
        },
      },
      rule,
      // 左图 + 右文本: the picture floats, the prose runs beside it
      {
        type: 'staticImage',
        attrs: {
          src: '/logo.png',
          alt: 'ticube',
          title: null,
          width: 30,
          layout: 'float-left',
          caption: 'Figure 4. Floats left, text on the right',
          captionPosition: 'below',
        },
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Left picture, right text: the picture floats left and this paragraph starts beside it, closing up under the picture once it runs past. A caption sits with the picture, so the label travels with the figure while the prose keeps its own line length.',
          },
        ],
      },
      rule,
      // 右图 + 左文本
      {
        type: 'staticImage',
        attrs: {
          src: '/logo.png',
          alt: 'ticube',
          title: null,
          width: 30,
          layout: 'float-right',
          caption: 'Figure 5. Floats right, text on the left',
          captionPosition: 'below',
        },
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Right picture, left text: the paragraph begins in the free space and only closes up under the picture at its end. Charts come after this, and a chart cannot wrap around anything - it clears the float for itself.',
          },
        ],
      },
      rule,
      // 左图表 / 中图表 / 右图表
      {
        type: 'dataChart',
        attrs: {
          caption: 'Questions answered per day, left',
          values: [3, 6, 2, 8, 5, 4, 7],
          kind: 'bar',
          align: 'left',
        },
      },
      rule,
      {
        type: 'dataChart',
        attrs: {
          caption: 'The same week as a line, centre',
          values: [3, 6, 2, 8, 5, 4, 7],
          kind: 'line',
          align: 'center',
        },
      },
      rule,
      {
        type: 'dataChart',
        attrs: {
          caption: 'A shorter series, right',
          values: [2, 5, 9, 4],
          kind: 'bar',
          align: 'right',
        },
      },
    ],
  }
}

/**
 * docFromAnswer is the answer the question supplies, shown in the answer panel when the reader asks for it.
 *
 * A written answer is not a copy of the reader's work: it is the text the question was built around, so it is a
 * document of its own - paragraphs, a formula, a figure - rendered by the same editor as everything else.
 */
export function docFromAnswer(question: BoardQuestion): JSONContent {
  if (question.titype === 'program') {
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
function optionBlock(text: string): JSONContent {
  const en = { type: 'i18nParagraph', attrs: { lang: 'en-US' }, content: [{ type: 'text', text }] }
  const translated = optionTranslations[text]
  if (!translated) {
    return { type: 'i18nGroup', content: [en] }
  }
  return {
    type: 'i18nGroup',
    content: [en, { type: 'i18nParagraph', attrs: { lang: 'zh-CN' }, content: [{ type: 'text', text: translated }] }],
  }
}

export function docFromFollowing(question: BoardQuestion): JSONContent {
  if (question.titype === 'judgement') {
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

  if (question.titype === 'descriptive') {
    return {
      type: 'doc',
      content: [{ type: 'descriptiveInput', content: [{ type: 'paragraph' }] }],
    }
  }

  if (question.titype === 'program') {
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

  const list = question.titype === 'multiple.choice' ? 'multipleChoiceList' : 'singleChoiceList'
  const item = question.titype === 'multiple.choice' ? 'multipleChoiceItem' : 'singleChoiceItem'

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
            content: [optionBlock(match?.[2] ?? option)],
          }
        }),
      },
    ],
  }
}
