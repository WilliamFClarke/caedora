'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

const load = () => import('@/components/connect-dialog').then((module) => module.ConnectDialog)
const ConnectDialog = dynamic(load, { ssr: false })

/** Fetch the dialog ahead of the click, when the pointer or focus reaches its button. */
export const preloadConnectDialog = () => { void load().catch(() => {}) }

/** The connect dialog brings the storage and Git code with it, so it loads on demand. */
export function LazyConnectDialog(props: {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: 'create' | 'open'
}) {
  const [wanted, setWanted] = useState(false)
  useEffect(() => { if (props.open) setWanted(true) }, [props.open])
  return wanted || props.open ? <ConnectDialog {...props} /> : null
}
