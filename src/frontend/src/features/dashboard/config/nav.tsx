import {
  ChartBarIcon,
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
  key: 'board' | 'analytics' | 'questionBank'
  title: string
  to: '/' | '/analytics' | '/question-bank'
  icon: ReactNode
}

export type NavAction = {
  key: 'console' | 'command' | 'help' | 'settings'
  title: string
  icon: ReactNode
}

// buildPrimaryNav keeps destinations, icons and labels together so the sidebar entries and the page
// header titles never drift apart. The icons name the surface: a board to practise on, charts to read the
// numbers, and a shelf for the question bank behind both.
export function buildPrimaryNav(text: Dictionary): NavLink[] {
  return [
    { key: 'board', title: text.dashboard.nav.board, to: '/', icon: <SquareKanbanIcon /> },
    { key: 'analytics', title: text.dashboard.nav.analytics, to: '/analytics', icon: <ChartBarIcon /> },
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
