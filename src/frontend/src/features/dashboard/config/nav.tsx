import {
  CircleHelpIcon,
  CommandIcon,
  LibraryBigIcon,
  Settings2Icon,
  SquareKanbanIcon,
  SquareTerminalIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { Dictionary } from '@/locales'

export type NavLink = {
  key: 'board' | 'questionBank'
  title: string
  to: '/' | '/question-bank'
  icon: ReactNode
}

export type NavAction = {
  key: 'console' | 'command' | 'help' | 'settings'
  title: string
  icon: ReactNode
}

// buildPrimaryNav keeps destinations, icons and labels together so the sidebar entries and the page header titles
// never drift apart. Two entries is the whole shell: the board follows the question type chosen at the top, and the
// shelf holds every bank regardless of it.
export function buildPrimaryNav(text: Dictionary): NavLink[] {
  return [
    { key: 'board', title: text.dashboard.nav.board, to: '/', icon: <SquareKanbanIcon /> },
    {
      key: 'questionBank',
      title: text.dashboard.nav.questionBank,
      to: '/question-bank',
      icon: <LibraryBigIcon />,
    },
  ]
}

// buildSecondaryNav returns the items stacked from the bottom of the sidebar upwards. Each entry
// carries a key so the shell opens the matching overlay instead of navigating.
export function buildSecondaryNav(text: Dictionary): NavAction[] {
  return [
    { key: 'console', title: text.dashboard.nav.console, icon: <SquareTerminalIcon /> },
    { key: 'command', title: text.dashboard.nav.command, icon: <CommandIcon /> },
    { key: 'help', title: text.dashboard.nav.help, icon: <CircleHelpIcon /> },
    { key: 'settings', title: text.dashboard.nav.settings, icon: <Settings2Icon /> },
  ]
}
