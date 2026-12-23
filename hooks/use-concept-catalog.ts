'use client'

import { useEffect, useRef, useState } from 'react'
import { loadConceptCatalog, type ConceptCache, type OkfConceptSummary } from '@/lib/okf'
import { rebuildBundleIndexes } from '@/lib/vault-index'
import type { FileEntry, VaultProvider } from '@/lib/types'

type Catalog = Record<string, OkfConceptSummary>

/**
 * A summary of every concept in the vault, for search, links and backlinks.
 * Follows `entries`, reading only the files whose version changed, and brings
 * the generated index files up to date once each load settles.
 */
export function useConceptCatalog(
  provider: VaultProvider | null,
  entries: FileEntry[],
  syncNonce: number
): Catalog {
  const [catalog, setCatalog] = useState<Catalog>({})
  const cacheRef = useRef<{ provider: VaultProvider; summaries: ConceptCache } | null>(null)

  useEffect(() => {
    if (!provider || entries.length === 0) {
      setCatalog({})
      return
    }
    if (cacheRef.current?.provider !== provider) {
      cacheRef.current = { provider, summaries: new Map() }
    }
    let cancelled = false
    let complete = true
    let timer: ReturnType<typeof setTimeout> | undefined
    void loadConceptCatalog(
      provider,
      entries,
      () => { complete = false },
      cacheRef.current.summaries
    ).then((next) => {
      if (cancelled) return
      setCatalog((previous) => (sameCatalog(previous, next) ? previous : next))
      // Reuse this exact snapshot. Never publish an index built from failed reads.
      if (complete) {
        timer = setTimeout(() => {
          void rebuildBundleIndexes(provider, entries, Object.values(next))
        }, 3_000)
      }
    })
    return () => {
      clearTimeout(timer)
      cancelled = true
    }
  }, [provider, entries, syncNonce])

  return catalog
}

/** Unchanged concepts keep their summary object, so identity is enough. */
function sameCatalog(a: Catalog, b: Catalog): boolean {
  const paths = Object.keys(b)
  return paths.length === Object.keys(a).length && paths.every((path) => a[path] === b[path])
}
