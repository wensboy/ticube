// The shadcn dark variant is class driven, so the chosen mode has to be mirrored onto the root element.
// Keeping it here means every "dark:" utility, images included, follows one source of truth.

import { useSyncExternalStore } from 'react'

export type ColorMode = 'light' | 'dark' | 'system'

/** ResolvedMode is the mode actually in effect: a system choice has already been answered by the media query. */
export type ResolvedMode = 'light' | 'dark'

const darkQuery = '(prefers-color-scheme: dark)'

let mode: ColorMode = 'system'
let watching = false
let resolved: ResolvedMode = 'light'

// listeners are told whenever the resolved mode changes, which is what lets a component swap an image in step with
// the class on the root element instead of reading it once on mount.
const listeners = new Set<() => void>()

// notify wakes every subscriber.
function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

// sync mirrors the current mode onto the root element. System resolves through the media query.
function sync(): void {
  const dark = mode === 'dark' || (mode === 'system' && window.matchMedia(darkQuery).matches)
  document.documentElement.classList.toggle('dark', dark)
  const next: ResolvedMode = dark ? 'dark' : 'light'
  syncFavicon(next)
  if (next !== resolved) {
    resolved = next
    notify()
  }
}

// syncFavicon swaps the tab icon with the mode.
//
// A browser draws the tab icon from a file of its own, so it never sees the class on the root element: the link is the
// only place the choice can be made. The element is the one index.html writes; a document without it is not an error,
// it just has no tab icon to change.
function syncFavicon(value: ResolvedMode): void {
  const link = document.getElementById('favicon')
  if (!(link instanceof HTMLLinkElement)) {
    return
  }
  const href = logoOf(value)
  if (link.getAttribute('href') !== href) {
    link.setAttribute('href', href)
  }
}

// setColorMode applies an explicit choice. A system choice keeps following the operating system, so the
// listener is installed once and stays registered for the lifetime of the page.
export function setColorMode(next: ColorMode): void {
  mode = next
  if (!watching) {
    watching = true
    window.matchMedia(darkQuery).addEventListener('change', sync)
  }
  sync()
}

// applySystemColorMode installs the system default before any setting has been loaded.
export function applySystemColorMode(): void {
  setColorMode('system')
}

/** subscribeColorMode registers a listener and answers the function that removes it. */
export function subscribeColorMode(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** currentColorMode answers the mode in effect right now. */
export function currentColorMode(): ResolvedMode {
  return resolved
}

/**
 * useResolvedColorMode answers the mode in effect and rerenders when it changes.
 *
 * Reading the class on the root element would be simpler and wrong: a class is not state, so nothing would rerender
 * when the setting changes and the image would keep showing the mode the page opened with.
 */
export function useResolvedColorMode(): ResolvedMode {
  return useSyncExternalStore(subscribeColorMode, currentColorMode, () => 'light')
}

/**
 * logoOf answers the logo of one mode.
 *
 * The two files are the same mark drawn for two surfaces: one for a light background, one for a dark one. Choosing
 * between them by mode is what keeps the mark legible when the theme changes, which a single image cannot do.
 */
export function logoOf(value: ResolvedMode): string {
  return `/ticube-${value}-logo.svg`
}

/** useLogo answers the logo of the mode in effect. */
export function useLogo(): string {
  return logoOf(useResolvedColorMode())
}
