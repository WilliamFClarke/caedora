'use client'

import { useMemo } from 'react'
import type { ReactNode } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/react'
import { RichTextEditorDemo } from '@/components/tiptap/rich-text-editor'
import { mdToTiptap, tiptapToMd, type TiptapDoc } from '@/lib/markdown'

interface EditorProps {
  initialMarkdown: string
  onChange: (markdown: string) => void
  fileKey: string
  contentRevision?: number
  onMetaAnchorChange?: (el: HTMLElement | null) => void
  documentHeader?: ReactNode
  /** Extra controls shown at the right end of the editor toolbar. */
  toolbarActions?: ReactNode
}

export function Editor({
  initialMarkdown,
  onChange,
  fileKey,
  contentRevision = 0,
  onMetaAnchorChange,
  documentHeader,
  toolbarActions,
}: EditorProps) {
  // The editor takes new content only with a new key or revision, so parsing the
  // Markdown again as each keystroke comes back round would be wasted.
  const initialContent = useMemo(
    () => mdToTiptap(initialMarkdown) as unknown,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fileKey, contentRevision],
  )

  return (
    <RichTextEditorDemo
      className="h-full border-0"
      contentKey={fileKey}
      contentRevision={contentRevision}
      content={initialContent}
      onMetaAnchorChange={onMetaAnchorChange}
      documentHeader={documentHeader}
      toolbarActions={toolbarActions}
      onUpdate={(editor: TiptapEditor) => {
        const json = editor.getJSON() as unknown as TiptapDoc
        onChange(tiptapToMd(json))
      }}
    />
  )
}
