'use client'

import { lazyDialog } from '@/components/lazy-dialog'

export const ConnectDialog = lazyDialog(() =>
  import('@/components/connect-dialog').then((mod) => mod.ConnectDialog)
)
export const SettingsDialog = lazyDialog(() =>
  import('@/components/settings-dialog').then((mod) => mod.SettingsDialog)
)
export const WorkoutTracker = lazyDialog(() =>
  import('@/components/workout/workout-tracker').then((mod) => mod.WorkoutTracker)
)
export const ConnectAiDialog = lazyDialog(() =>
  import('./connect-ai-dialog').then((mod) => mod.ConnectAiDialog)
)
export const VaultManagerDialog = lazyDialog(() =>
  import('./vault-manager-dialog').then((mod) => mod.VaultManagerDialog)
)
export const TemplateBrowserDialog = lazyDialog(() =>
  import('./template-browser-dialog').then((mod) => mod.TemplateBrowserDialog)
)
