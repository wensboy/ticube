import {
  AlignLeftIcon,
  CheckCheckIcon,
  CircleDotIcon,
  CodeIcon,
  FileQuestionMarkIcon,
  ListChecksIcon,
  TextCursorInputIcon,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'

// lucideIcons maps the icon names configuration uses for built-in question types to their lucide components. A
// non-path icon string is a lucide name; a path-like icon string is rendered as an image, which is how uploaded SVG
// icons are shown.
const lucideIcons: Record<string, LucideIcon> = {
  'circle-dot': CircleDotIcon,
  'list-checks': ListChecksIcon,
  'check-check': CheckCheckIcon,
  'text-cursor-input': TextCursorInputIcon,
  'align-left': AlignLeftIcon,
  code: CodeIcon,
}

/** isIconPath reports whether the stored icon is a path-like value instead of a built-in lucide icon name. */
export function isQuestionTypeIconPath(icon: string): boolean {
  const value = icon.trim()
  if (!value) {
    return false
  }
  return (
    value.startsWith('data:') ||
    value.startsWith('/') ||
    value.startsWith('./') ||
    value.startsWith('../') ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) ||
    /\.svg$/i.test(value)
  )
}

/** QuestionTypeIcon renders an internal type's lucide icon or a custom type's uploaded SVG icon. */
export function QuestionTypeIcon({ icon, className }: { icon: string; className?: string }) {
  const value = icon.trim()
  if (!value) {
    return <FileQuestionMarkIcon className={cn('shrink-0 text-muted-foreground', className)} />
  }
  if (isQuestionTypeIconPath(value)) {
    return <img src={value} alt="" className={cn('shrink-0 object-contain', className)} />
  }
  const Icon = lucideIcons[value] ?? lucideIcons[value.toLowerCase()]
  if (Icon) {
    return <Icon className={cn('shrink-0', className)} />
  }
  return <FileQuestionMarkIcon className={cn('shrink-0 text-muted-foreground', className)} />
}
