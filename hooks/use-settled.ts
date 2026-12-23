'use client'

import { useEffect, useState } from 'react'

/**
 * Follows `value` once it has stopped changing for `delayMs`, for work too slow
 * to repeat on every keystroke. A new `key`, such as another file, is followed
 * at once so nothing from the previous one lingers.
 */
export function useSettled<T>(value: T, key: string, delayMs: number): T {
  const [settled, setSettled] = useState({ key, value })
  if (settled.key !== key) setSettled({ key, value })

  useEffect(() => {
    const timer = setTimeout(
      () => setSettled((prev) => (prev.value === value ? prev : { key, value })),
      delayMs
    )
    return () => clearTimeout(timer)
  }, [value, key, delayMs])

  return settled.key === key ? settled.value : value
}
