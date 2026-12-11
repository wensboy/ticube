import { Extension } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { RefObject } from 'react'

/**
 * SlashKeyBridge is the one wire between the palette (React state) and the editor (ProseMirror plugins).
 *
 * The palette cannot intercept keys from its own DOM: the events land in the contenteditable, and ProseMirror acts
 * on them before React's delegated listener sees anything. A plugin is the only place that runs early enough.
 */
export type SlashKeyBridge = {
  /** isOpen tells the plugin whether the palette is waiting for a key. */
  isOpen: () => boolean
  /** onKey handles one key press while open and answers whether it consumed it. */
  onKey: (event: KeyboardEvent) => boolean
}

/** createSlashMenuExtension lets the palette claim arrow, enter and escape while it is open. */
export function createSlashMenuExtension(bridge: RefObject<SlashKeyBridge | null>) {
  return Extension.create({
    name: 'slashMenuKeys',
    addProseMirrorPlugins() {
      return [
        new Plugin({
          key: new PluginKey('slashMenuKeys'),
          props: {
            handleKeyDown(_view, event) {
              const current = bridge.current
              if (!current || !current.isOpen()) {
                return false
              }
              return current.onKey(event)
            },
          },
        }),
      ]
    },
  })
}
