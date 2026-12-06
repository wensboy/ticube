import { EditorContent } from '@tiptap/react'
import type { JSONContent } from '@tiptap/react'
import { useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { buildSlashCommands, type SlashCommand } from '@/editor/commands'
import { useRichTextEditor, type RichTextValue } from '@/editor/core/useRichTextEditor'
import { EditorBubbleMenu } from '@/editor/menus/EditorBubbleMenu'
import { SlashMenu } from '@/editor/menus/SlashMenu'
import { createSlashMenuExtension } from '@/editor/menus/slashExtension'
import type { SlashKeyBridge } from '@/editor/menus/slashExtension'
import { menusFor, type EditorPreset } from '@/editor/presets'
import { cn } from '@/lib/utils'
import { useText } from '@/locales'

// prose keeps the document readable without a typography plugin: the nodes an editor can produce are fixed, so the
// few rules they need live here rather than in a global stylesheet.
const prose = [
  '[&_.tiptap]:min-h-24 [&_.tiptap]:outline-none',
  '[&_.tiptap_p]:my-1',
  '[&_.tiptap_h2]:mt-3 [&_.tiptap_h2]:text-base [&_.tiptap_h2]:font-semibold',
  '[&_.tiptap_h3]:mt-2 [&_.tiptap_h3]:font-semibold',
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
}: RichTextEditorProps) {
  const text = useText()
  const messages = text.editor
  const menus = menusFor(preset)

  // The palette's keys are claimed inside ProseMirror, so the bridge has to exist before the editor is built.
  const bridge = useRef<SlashKeyBridge | null>(null)
  const extensions = useMemo(
    () => (menus.slash ? [createSlashMenuExtension(bridge)] : []),
    [menus.slash],
  )

  const editor = useRichTextEditor({
    preset,
    value,
    editable,
    extraExtensions: extensions,
    onChange,
  })

  const commands = useMemo(
    () => [...buildSlashCommands(messages.commands), ...(slashCommands ?? [])],
    [messages.commands, slashCommands],
  )

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      {/* Read only means no menus at all: a mark button that cannot write would be a lie, and the palette would
          offer blocks into a document nobody may change. */}
      {menus.bubble && editable ? (
        <EditorBubbleMenu editor={editor} actions={bubbleActions} />
      ) : null}
      <EditorContent
        editor={editor}
        aria-label={ariaLabel}
        className={cn('rounded-lg border border-input px-3 py-2 text-sm', prose, contentClassName)}
      />
      {menus.slash && editable ? (
        <SlashMenu editor={editor} bridge={bridge} commands={commands} />
      ) : null}
    </div>
  )
}
