'use client'

import type { ReactNode } from 'react'
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar'

/** Title row shared by the Dashboard and Dataset views, with actions in the top corner. */
export function ViewHeader({
  title,
  description,
  meta,
  actions,
  statusButton,
}: {
  title: string
  description?: string
  meta?: ReactNode
  actions?: ReactNode
  /** Save state and note details, shown beside the title on phones. */
  statusButton?: ReactNode
}) {
  const { canCollapse } = useSidebar()
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 items-start gap-2 sm:gap-3">
      {canCollapse && <SidebarTrigger className="mt-0.5 -ml-2 size-8 shrink-0 sm:ml-0" />}
      <div className="min-w-0 flex-1 space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight break-words">{title}</h1>
        {description && <p className="text-muted-foreground text-sm break-words">{description}</p>}
        {meta}
      </div>
      {statusButton}
      </div>
      {actions && <div className="flex w-full items-center gap-2 max-sm:[&>[data-slot=toggle-group]]:ml-auto sm:w-auto sm:shrink-0 sm:justify-end">{actions}</div>}
    </header>
  )
}
