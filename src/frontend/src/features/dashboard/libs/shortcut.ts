// ShortcutKeyboardEvent is the slice of a keyboard event the reader needs, so the pure function stays free of React
// and of the DOM event the component happens to receive.
type ShortcutKeyboardEvent = Pick<
  KeyboardEvent,
  'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'
>

// modifierNames lists the functional keys that may open a chord, in the order the label prints them. The names are
// spelled out rather than drawn as platform glyphs, so one shortcut reads the same on every system; the primary
// modifier is Mod instead of the Cmd or Ctrl the host happens to use.
const modifierNames: Array<[keyof ShortcutKeyboardEvent, string]> = [
  ['ctrlKey', 'Ctrl'],
  ['shiftKey', 'Shift'],
  ['altKey', 'Alt'],
  ['metaKey', 'Mod'],
]

// separator joins the keys of one chord. The stored label and the keycap both read from it, so the two never drift.
const separator = '+'

// namedKeys maps the keys without a printable character onto the word the keyboard prints.
const namedKeys: Record<string, string> = {
  ' ': 'Space',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Enter: 'Enter',
  Escape: 'Esc',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Tab: 'Tab',
}

// readShortcut turns one keydown into the label to store, or null when the press is not a shortcut.
//
// A shortcut has to open with a functional key and close with a printable one: a bare letter is typing, and a
// modifier on its own is the first half of a chord the user has not finished yet. Prefix keys are not modelled, so
// the leading modifiers are the only ones considered.
export function readShortcut(event: ShortcutKeyboardEvent): string | null {
  if (isModifier(event.key)) {
    return null
  }

  const modifiers = modifierNames
    .filter(([flag]) => event[flag] === true)
    .map(([, name]) => name)

  if (modifiers.length === 0) {
    return null
  }

  const label = readKeyLabel(event.key)
  if (!label) {
    return null
  }

  // One separator between every key: "CtrlShiftA" reads as a single word, while "Ctrl+Shift+A" reads as the three
  // presses it took, in the field and on the keycap alike.
  return [...modifiers, label].join(separator)
}

// isModifier reports whether the key on its own is a functional key. The event flags cover the held state, but the
// first press of a chord arrives as keydown on the modifier itself, and that must not be recorded.
function isModifier(key: string): boolean {
  return key === 'Meta' || key === 'Control' || key === 'Alt' || key === 'Shift'
}

// readKeyLabel prints the closing key, or null when the key has no short label to print.
//
// A single character is upper cased so a lower case press still reads as its keycap. Function keys are taken from
// the browser as named. Anything else, a media key for instance, reports a name too long to sit on a keycap, so it
// is refused rather than stored as an unreadable string.
function readKeyLabel(key: string): string | null {
  const named = namedKeys[key]
  if (named) {
    return named
  }
  if (key.length === 1) {
    return key.toUpperCase()
  }
  return /^F\d{1,2}$/.test(key) ? key : null
}
