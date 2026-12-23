'use client'

import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useVault } from '@/lib/vault-context'
import { isDesktopApp } from '@/lib/desktop'

const Launcher = dynamic(() => import('./launcher').then((module) => module.Launcher), { ssr: false })
const never = () => () => {}

/**
 * Serves the product page as ready-made HTML. The desktop app swaps it for the
 * launcher (the script in the root layout hides it before the first paint), and
 * anyone with an open vault goes straight there.
 */
export function HomeGate({ children }: { children: ReactNode }) {
  const router = useRouter()
  const { status } = useVault()
  const desktop = useSyncExternalStore(never, isDesktopApp, () => false)

  useEffect(() => {
    if (status.state === 'ready') router.replace('/vault')
  }, [status.state, router])

  return desktop ? <Launcher /> : children
}
