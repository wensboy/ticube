import { Placeholder } from '@tiptap/extension-placeholder'
import { EditorContent } from '@tiptap/react'
import type { Editor, JSONContent } from '@tiptap/react'
import { useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { buildSlashCommands, type SlashCommand } from '@/editor/richtext/commands'
import { useRichTextEditor, type RichTextValue } from '@/editor/richtext/core/useRichTextEditor'
import { EditorBubbleMenu } from '@/editor/richtext/menus/EditorBubbleMenu'
import { LinkMenu } from '@/editor/richtext/menus/LinkMenu'
import { useDocumentLang, type DocumentLanguageScope } from '@/editor/richtext/nodes/i18n/language'
import { mergeLanguages, selectLanguage } from '@/editor/richtext/nodes/i18n/transform'
import { SlashMenu } from '@/editor/richtext/menus/SlashMenu'
import { createSlashMenuExtension } from '@/editor/richtext/menus/slashExtension'
import type { SlashKeyBridge } from '@/editor/richtext/menus/slashExtension'
import { menusFor, type EditorPreset } from '@/editor/richtext/presets'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// prose keeps the document readable without a typography plugin: the nodes an editor can produce are fixed, so the
// few rules they need live here rather than in a global stylesheet.
const prose = [
  '[&_.tiptap]:min-h-24 [&_.tiptap]:outline-none',
  '[&_.tiptap_p]:my-1',
  '[&_.tiptap_h1]:mt-3 [&_.tiptap_h1]:text-lg [&_.tiptap_h1]:font-semibold',
  '[&_.tiptap_h2]:mt-3 [&_.tiptap_h2]:text-base [&_.tiptap_h2]:font-semibold',
  '[&_.tiptap_h3]:mt-2 [&_.tiptap_h3]:font-semibold',
  '[&_.tiptap_a]:text-primary [&_.tiptap_a]:underline [&_.tiptap_a]:underline-offset-2',
  '[&_.tiptap_h4]:mt-2 [&_.tiptap_h4]:text-sm [&_.tiptap_h4]:font-semibold',
  '[&_.tiptap_h5]:mt-2 [&_.tiptap_h5]:text-sm [&_.tiptap_h5]:font-medium',
  '[&_.tiptap_h6]:mt-2 [&_.tiptap_h6]:text-xs [&_.tiptap_h6]:font-medium [&_.tiptap_h6]:uppercase [&_.tiptap_h6]:tracking-wide',
  '[&_.tiptap_h1]:my-1 [&_.tiptap_h2]:my-1 [&_.tiptap_h3]:my-1 [&_.tiptap_h4]:my-1 [&_.tiptap_h5]:my-1 [&_.tiptap_h6]:my-1',
  '[&_.tiptap_ul]:my-1 [&_.tiptap_ul]:list-disc [&_.tiptap_ul]:pl-5',
  '[&_.tiptap_ol]:my-1 [&_.tiptap_ol]:list-decimal [&_.tiptap_ol]:pl-5',
  '[&_.tiptap_blockquote]:my-2 [&_.tiptap_blockquote]:border-l-2 [&_.tiptap_blockquote]:pl-3 [&_.tiptap_blockquote]:text-muted-foreground',
  '[&_.tiptap_pre]:my-2 [&_.tiptap_pre]:rounded-md [&_.tiptap_pre]:bg-muted [&_.tiptap_pre]:p-2 [&_.tiptap_pre]:font-mono [&_.tiptap_pre]:text-xs',
  '[&_.tiptap_code]:rounded [&_.tiptap_code]:bg-muted [&_.tiptap_code]:px-1 [&_.tiptap_code]:font-mono [&_.tiptap_code]:text-xs',
  '[&_.tiptap_hr]:my-3 [&_.tiptap_hr]:border-border',
  '[&_.tiptap_mark]:rounded-sm [&_.tiptap_mark]:bg-yellow-200/60 [&_.tiptap_mark]:px-0.5',
].join(' ')

export type RichTextEditorProps = {
  /** preset picks the schema and the menus the area gets. */
  preset: EditorPreset
  /** value is the document; the editor is the only thing that writes it. */
  value: RichTextValue
  /** onChange receives the whole document as Tiptap JSON. */
  onChange?: (value: JSONContent) => void
  /** editable separates display from authoring; the caller decides, the editor obeys. */
  editable?: boolean
  /** bubbleActions are area specific selection actions, appended to the shared marks. */
  bubbleActions?: ReactNode
  /** slashCommands extend the "/" palette for this area or question type. */
  slashCommands?: SlashCommand[]
  /** ariaLabel names the editing surface for assistive technology. */
  ariaLabel?: string
  className?: string
  /** contentClassName reaches the content box, for a host that supplies the frame itself. */
  contentClassName?: string
  /** onReady hands the editor instance to the host, for controls that live outside the editing surface. */
  onReady?: (editor: Editor | null) => void
  /**
   * i18nScope is the panel this surface belongs to. It decides which language the translated paragraphs are read in,
   * so the reference material and the answer can be read in different languages at once.
   */
  i18nScope?: DocumentLanguageScope
  /**
   * annotatable mounts the selection menu on a surface nobody may type in. An answer is read, not written, but a reader
   * marking a phrase in it is the whole point of putting it beside the question.
   */
  annotatable?: boolean
}

/**
 * RichTextEditor is the surface a feature mounts. It picks its schema and menus from the preset, owns the editor
 * instance, and takes and returns a Tiptap document - question type, options and scoring stay with the caller.
 */
export function RichTextEditor({
  preset,
  value,
  onChange,
  editable = true,
  bubbleActions,
  slashCommands,
  ariaLabel,
  className,
  contentClassName,
  onReady,
  annotatable = false,
  i18nScope = 'preceding',
}: RichTextEditorProps) {
  const text = useText()
  const messages = text.editor
  const menus = menusFor(preset)

  // The palette's keys are claimed inside ProseMirror, so the bridge has to exist before the editor is built.
  const bridge = useRef<SlashKeyBridge | null>(null)
  const extensions = useMemo(() => {
    const list = menus.slash ? [createSlashMenuExtension(bridge)] : []
    // The empty-block mark, with no text: what is wanted is a line for the caret to stand on, not a hint to read.
    // includeChildren reaches the blocks inside a node view, which is where the writing actually happens.
    list.push(Placeholder.configure({ placeholder: '', includeChildren: true }))
    return list
  }, [menus.slash])

  const lang = useDocumentLang(i18nScope)
  // The document as it arrived, all languages in it. It is the source the edited copy is merged back into.
  const source = useRef<JSONContent | null>(null)
  if (value) {
    source.current = value
  }
  const shown = useMemo(() => (value ? selectLanguage(value, lang) : value), [value, lang])

  const editor = useRichTextEditor({
    preset,
    value: shown,
    editable,
    extraExtensions: extensions,
    onChange: (doc) => {
      // The editor only ever saw one language; the others are carried back in before the host hears about the edit.
      onChange?.(source.current ? mergeLanguages(doc, source.current, lang) : doc)
    },
  })

  // The host gets the instance once it exists, and loses it when the surface goes away: a toolbar that outlives its
  // editor would point at a destroyed state.
  useEffect(() => {
    onReady?.(editor ?? null)
    return () => onReady?.(null)
  }, [editor, onReady])

  const commands = useMemo(
    () => [...buildSlashCommands(messages.commands), ...(slashCommands ?? [])],
    [messages.commands, slashCommands],
  )

  // A surface that fills its panel has empty space under the last line. A press there belongs to the editor, but
  // ProseMirror would move the caret to the nearest position - usually the end of the document. Keeping the selection
  // and only taking focus is what "click anywhere and carry on where you were" means.
  const focusWithoutMoving = (event: React.MouseEvent) => {
    if (event.target !== editor.view.dom) {
      return
    }
    event.preventDefault()
    editor.commands.focus()
  }

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)} onMouseDown={focusWithoutMoving}>
      {/* Read only means no menus at all: a mark button that cannot write would be a lie, and the palette would
          offer blocks into a document nobody may change. */}
      {menus.bubble && (editable || annotatable) ? (
        <EditorBubbleMenu editor={editor} actions={bubbleActions} />
      ) : null}
      <EditorContent
        editor={editor}
        aria-label={ariaLabel}
        className={cn('rounded-lg border border-input px-3 py-2 text-sm', prose, contentClassName)}
      />
      {editable ? <LinkMenu editor={editor} /> : null}
      {menus.slash && editable ? (
        <SlashMenu editor={editor} bridge={bridge} commands={commands} />
      ) : null}
    </div>
  )
}
