import { useEditor } from '@tiptap/react'
import type { Editor, Extensions, JSONContent } from '@tiptap/react'
import { useEffect, useRef } from 'react'
import { extensionsFor, type EditorPreset } from '@/editor/presets'

/** RichTextValue is a Tiptap document, or null while the field has never been filled. */
export type RichTextValue = JSONContent | null

/**
 * useRichTextEditor builds one editor for one area and keeps it in step with its owner.
 *
 * The document leaves as Tiptap JSON and comes back as Tiptap JSON: the business side keeps whatever it needs
 * beside it, and this hook never looks inside the document.
 */
export function useRichTextEditor({
  preset,
  value,
  editable = true,
  extraExtensions = [],
  onChange,
}: {
  preset: EditorPreset
  value: RichTextValue
  editable?: boolean
  /** extraExtensions are the menu or node extensions an area adds on top of the preset. */
  extraExtensions?: Extensions
  onChange?: (value: JSONContent) => void
}): Editor {
  // The last document this editor emitted. An incoming value equal to it is the echo of the user's own typing and
  // must not be written back, or the caret jumps to the end of a paragraph mid sentence.
  const emitted = useRef<string>('')

  const editor = useEditor({
    extensions: [...extensionsFor(preset), ...extraExtensions],
    content: value ?? undefined,
    editable,
    onUpdate: ({ editor: current }) => {
      const json = current.getJSON()
      emitted.current = JSON.stringify(json)
      onChange?.(json)
    },
    editorProps: {
      attributes: {
        class: 'outline-none',
      },
    },
  })

  useEffect(() => {
    if (!value) {
      return
    }
    const next = JSON.stringify(value)
    if (next === emitted.current || next === JSON.stringify(editor.getJSON())) {
      return
    }
    // A value that did not come from this editor is a different document: a reset, or another question opened.
    editor.commands.setContent(value, { emitUpdate: false })
    emitted.current = next
  }, [editor, value])

  useEffect(() => {
    if (editor.isEditable !== editable) {
      editor.setEditable(editable)
    }
  }, [editor, editable])

  return editor
}
