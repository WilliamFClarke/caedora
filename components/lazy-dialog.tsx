'use client'

import { useEffect, useState, type ComponentType } from 'react'

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * Wraps a dialog so its code stays out of the first download. It is fetched
 * once the page is idle, so the first click is instant and still works if the
 * connection drops, and it mounts the first time it opens.
 */
export function lazyDialog<P extends DialogProps>(load: () => Promise<ComponentType<P>>) {
  return function LazyDialog(props: P) {
    const { open, onOpenChange } = props
    const [Dialog, setDialog] = useState<ComponentType<P> | null>(null)

    useEffect(() => whenIdle(() => void load().catch(() => {})), [])

    useEffect(() => {
      if (!open || Dialog) return
      let cancelled = false
      load().then(
        (loaded) => {
          if (!cancelled) setDialog(() => loaded)
        },
        (error) => {
          // Close it again so the next click retries the download.
          console.error('Could not load a dialog', error)
          if (!cancelled) onOpenChange(false)
        }
      )
      return () => {
        cancelled = true
      }
    }, [open, onOpenChange, Dialog])

    return Dialog ? <Dialog {...props} /> : null
  }
}

/** Safari has no requestIdleCallback. Returns a function that cancels the wait. */
function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(run, { timeout: 5_000 })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(run, 2_000)
  return () => window.clearTimeout(id)
}
