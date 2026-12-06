import {
  BarChart3Icon,
  CodeXmlIcon,
  ImageIcon,
  ListIcon,
  ListOrderedIcon,
  MinusIcon,
  QuoteIcon,
  SigmaIcon,
  TextIcon,
} from 'lucide-react'
import type { Editor } from '@tiptap/react'
import type { ReactNode } from 'react'
import type { Dictionary } from '@/locales'

/**
 * SlashCommand is one entry of the "/" palette.
 *
 * A command is data, not a component: the area (or the question type) hands over a list, the palette renders it and
 * runs the chosen one. That is what keeps one menu serving every area instead of an implementation per surface.
 */
export type SlashCommand = {
  /** key identifies the command across injected lists. */
  key: string
  /** label is already localised by whoever built the list. */
  label: string
  /** hint is a short explanation printed under the label. */
  hint?: string
  icon: ReactNode
  /** keywords let a command match a search it does not name, e.g. "list" for "Bullet list". */
  keywords?: string[]
  run: (editor: Editor) => void
}

/**
 * buildSlashCommands returns the block insertion commands every area can offer.
 *
 * Text formatting is deliberately absent: it belongs to the bubble menu, where the selection already exists, and
 * duplicating it here would mean two places to keep in step.
 */
export function buildSlashCommands(labels: Dictionary['editor']['commands']): SlashCommand[] {
  return [
    {
      key: 'text',
      label: labels.text,
      icon: <TextIcon />,
      keywords: ['paragraph', 'text'],
      run: (editor) => editor.chain().focus().setParagraph().run(),
    },
    {
      key: 'bulletList',
      label: labels.bulletList,
      icon: <ListIcon />,
      keywords: ['list', 'bullet', 'ul'],
      run: (editor) => editor.chain().focus().toggleBulletList().run(),
    },
    {
      key: 'orderedList',
      label: labels.orderedList,
      icon: <ListOrderedIcon />,
      keywords: ['list', 'number', 'ol'],
      run: (editor) => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      key: 'quote',
      label: labels.quote,
      icon: <QuoteIcon />,
      keywords: ['quote', 'blockquote'],
      run: (editor) => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      key: 'codeBlock',
      label: labels.codeBlock,
      icon: <CodeXmlIcon />,
      keywords: ['code', 'pre'],
      run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      key: 'math',
      label: labels.math,
      icon: <SigmaIcon />,
      keywords: ['math', 'formula', 'latex', 'katex'],
      // A formula needs its LaTeX from somewhere; until the insertion dialog exists the command drops a starter
      // expression, which is also the shortest way to see that the node renders.
      run: (editor) => editor.chain().focus().insertInlineMath({ latex: 'E = mc^2' }).run(),
    },
    {
      key: 'image',
      label: labels.image,
      icon: <ImageIcon />,
      keywords: ['image', 'picture', 'photo'],
      run: (editor) =>
        editor.chain().focus().setImage({ src: '/logo.png', alt: 'ticube' }).run(),
    },
    {
      key: 'chart',
      label: labels.chart,
      icon: <BarChart3Icon />,
      keywords: ['chart', 'plot', 'data'],
      run: (editor) =>
        editor
          .chain()
          .focus()
          .insertContent({
            type: 'dataChart',
            attrs: { caption: '', values: [4, 7, 3, 8, 5] },
          })
          .run(),
    },
    {
      key: 'divider',
      label: labels.divider,
      icon: <MinusIcon />,
      keywords: ['divider', 'rule', 'hr'],
      run: (editor) => editor.chain().focus().setHorizontalRule().run(),
    },
  ]
}

/** matchesCommand reports whether a command answers a query, over its label, key and keywords. */
export function matchesCommand(command: SlashCommand, query: string): boolean {
  if (!query) {
    return true
  }
  const needle = query.toLowerCase()
  return [command.label, command.key, ...(command.keywords ?? [])].some((field) =>
    field.toLowerCase().includes(needle),
  )
}
