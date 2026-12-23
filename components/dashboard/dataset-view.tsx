'use client'

import { useMemo, type ReactNode } from 'react'
import { Dumbbell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DataTable } from './dashboard-items'
import { ViewHeader } from './view-header'
import { parseDataset } from '@/lib/dataset'
import { prettyLabel } from '@/lib/dashboard/evaluate'
import type { ValueFormat } from '@/lib/dashboard/spec'
import { isWorkoutDataset } from '@/lib/workout'

const FORMATS: Record<string, ValueFormat> = {
  currency: 'currency',
  number: 'number',
  percent: 'percent-points',
  date: 'date',
}

/** Read-only, sortable table view of a Dataset concept. */
export function DatasetView({
  path,
  raw,
  title,
  description,
  viewToggle,
  statusButton,
  onStartWorkout,
}: {
  path: string
  raw: string
  title: string
  description?: string
  viewToggle?: ReactNode
  statusButton?: ReactNode
  onStartWorkout?: () => void
}) {
  const dataset = useMemo(() => parseDataset(path, raw), [path, raw])
  const columns = dataset.schema.columns.map((column) => ({
    key: column.name,
    label: column.label ?? prettyLabel(column.name),
    spec: { format: FORMATS[column.type] ?? 'text', currency: column.currency ?? 'GBP' },
  }))
  const rows = dataset.rows.map((row) => dataset.schema.columns.map((column) => row[column.name] ?? null))

  return (
    <div data-testid="dataset-view" className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6">
        <ViewHeader
          title={title}
          description={description}
          statusButton={statusButton}
          actions={
            <>
              {onStartWorkout && isWorkoutDataset(dataset) && (
                <Button type="button" size="sm" className="h-8" onClick={onStartWorkout}>
                  <Dumbbell className="size-4" />
                  Start workout
                </Button>
              )}
              {viewToggle}
            </>
          }
          meta={
            <p className="text-muted-foreground text-xs">
              {dataset.rows.length} row{dataset.rows.length === 1 ? '' : 's'}
              {dataset.inferred ? ' · column types inferred from the table' : ''}
            </p>
          }
        />
        <DataTable columns={columns} rows={rows} sortable />
      </div>
    </div>
  )
}
