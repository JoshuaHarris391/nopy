import type { ElementType } from 'react'
import { BookOpen, MessageCircle, BarChart3, Target } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: ElementType
}

export interface NavGroup {
  name: string
  items: NavItem[]
  /** Stays while private mode hides the pages that use AI. */
  inPrivate?: boolean
}

/** The pages nopy offers from everywhere, in the order they are used: write, then talk, then look back. */
const GROUPS: NavGroup[] = [
  { name: 'Write', items: [{ to: '/journal', icon: BookOpen, label: 'Journal' }], inPrivate: true },
  { name: 'Talk', items: [{ to: '/chat', icon: MessageCircle, label: 'Companion' }] },
  {
    name: 'Look back',
    items: [
      { to: '/insights', icon: BarChart3, label: 'Insights' },
      { to: '/profile', icon: Target, label: 'Profile' },
    ],
  },
]

export function navGroups(privateMode: boolean): NavGroup[] {
  return privateMode ? GROUPS.filter((g) => g.inPrivate) : GROUPS
}

/** Whether the page at `pathname` belongs to this item. What nopy reads is part of the companion. */
export function isCurrent(to: string, pathname: string): boolean {
  if (to === '/chat' && pathname.startsWith('/context')) return true
  return pathname === to || pathname.startsWith(`${to}/`)
}
