import { useEffect, useRef, useState } from 'react'

export const imageTypes = 'image/png,image/jpeg,image/webp,image/gif'

// Embed in Markdown so exported and offline notes keep their images after reload.
export function useImageUpload({ onUpload }: { onUpload: (url: string, name: string) => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const reader = useRef<FileReader | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => reader.current?.abort(), [])

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''
    reader.current?.abort()
    setUploading(false)
    if (!imageTypes.split(',').includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
      setError('Choose a PNG, JPEG, WebP or GIF up to 2 MB.')
      return
    }
    const next = new FileReader()
    reader.current = next
    setError(null)
    setUploading(true)
    next.onerror = () => {
      setUploading(false)
      setError('Could not read this file. Try another image.')
    }
    next.onload = () => {
      setUploading(false)
      if (typeof next.result === 'string') onUpload(next.result, file.name)
    }
    next.readAsDataURL(file)
  }

  return { fileInputRef, handleFileChange, uploading, error }
}
