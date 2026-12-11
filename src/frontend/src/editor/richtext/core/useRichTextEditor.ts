import { useEditor } from '@tiptap/react'
import type { Editor, Extensions, JSONContent } from '@tiptap/react'
import { useEffect, useMemo, useRef } from 'react'
import { replaceDocument } from '@/editor/richtext/nodes/shared/documentReplacement'
import { extensionsFor, type EditorPreset } from '@/editor/richtext/presets'

/** RichTextValue is a Tiptap document, or null while the field has never been filled. */
export type RichTextValue = JSONContent | null

// Held at module level so the option object is the same one every render: the editor compares its options by identity,
// and a fresh object per render reads as "options changed".
const editorProps = {
  attributes: {
    class: 'outline-none',
  },
}

/**
 * useRichTextEditor builds one editor for one area and keeps it in step with its owner.
 *
 * The document leaves as Tiptap JSON and comes back as Tiptap JSON: the business side keeps whatever it needs
 * beside it, and this hook never looks inside the document.
 *
 * The extension list is memoised, and that is not a performance note. `useEditor` compares the options it was given
 * with the ones the editor holds on every render, and an extensions array rebuilt from scratch counts as different -
 * so the editor would be reconfigured on every keystroke, taking the caret and the current selection with it. One
 * array, one identity.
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

  // content is the opening document and nothing else. If it followed value, every keystroke would hand the editor a
  // new object - the very document it just produced - and the options comparison would reconfigure the editor on the
  // same tick, dropping the caret mid word. Updates from outside arrive through setContent below.
  const opening = useRef(value)

  const extensions = useMemo(
    () => [...extensionsFor(preset), ...extraExtensions],
    [preset, extraExtensions],
  )

  const editor = useEditor({
    extensions,
    content: opening.current ?? undefined,
    editable,
    onUpdate: ({ editor: current }) => {
      const json = current.getJSON()
      emitted.current = JSON.stringify(json)
      onChange?.(json)
    },
    editorProps,
  })

  useEffect(() => {
    if (!value) {
      return
    }
    const next = JSON.stringify(value)
    if (next === emitted.current || next === JSON.stringify(editor.getJSON())) {
      return
    }
    // A value that did not come from this editor is a different document: a reset, or another question opened. It is
    // announced as a replacement so the answer guard can tell it apart from an edit that happens to span the document.
    replaceDocument(() => editor.commands.setContent(value, { emitUpdate: false }))
    emitted.current = next
  }, [editor, value])

  useEffect(() => {
    if (editor.isEditable !== editable) {
      editor.setEditable(editable)
    }
  }, [editor, editable])

  return editor
}
