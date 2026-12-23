'use client'

import { useRef, useState } from 'react'
import Image, { getImageProps } from 'next/image'
import { useTheme } from 'next-themes'
import { ChartNoAxesCombined, FileText, Maximize2, Network, Search, X } from 'lucide-react'

const slides = [
  { id: 'graph', label: 'Link map', icon: Network, alt: 'A map of links between nine field notes',
    caption: 'Trace connections from a single observation to the rest of your research.' },
  { id: 'editor', label: 'Editor', icon: FileText, alt: 'Life between tides, a field note with a quote and a survey table',
    caption: 'Write in a visual editor. Keep the original Markdown, tags and links.' },
  { id: 'search', label: 'Related', icon: Search, alt: 'Related search showing links and tags shared by coastal field notes',
    caption: 'See why each suggestion belongs, from a backlink to a shared tag.' },
  { id: 'dashboard', label: 'Dashboard', icon: ChartNoAxesCombined, alt: 'A fitness dashboard with progress figures and charts',
    caption: 'Turn tables in your notes into charts and summaries that update with the data.' },
] as const

export function ProductTour() {
  const [active, setActive] = useState(0)
  const slide = slides[active]
  return (
    <section id="features" aria-label="Explore Caedora" className="tour mx-auto w-full max-w-6xl scroll-mt-20 px-3 sm:px-7">
      <div role="group" aria-label="Product views" className="tour-controls mx-auto mb-5 flex w-fit max-w-full flex-wrap justify-center rounded-full max-[359px]:grid max-[359px]:w-full max-[359px]:grid-cols-2 max-[359px]:rounded-2xl border p-1">
        {slides.map(({ id, icon: Icon, label }, index) => (
          <button key={id} type="button" aria-pressed={active === index} onClick={() => setActive(index)}
            className="flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full px-2 text-xs font-medium transition-colors sm:px-5 sm:text-sm">
            <Icon className="hidden size-4 sm:block" />{label}
          </button>
        ))}
      </div>
      <div className="tour-stage relative">
        <ScreenshotFrame name={slide.id} alt={slide.alt} phone={[780, 1160]} sizes="(max-width: 1152px) 100vw, 1100px" />
      </div>
      <p className="text-muted-foreground mx-auto mt-6 max-w-xl text-balance text-sm leading-relaxed sm:text-base" aria-live="polite">
        {slide.caption}
      </p>
    </section>
  )
}

interface Shot {
  name: string
  alt: string
  width?: number
  height?: number
  /** Size of the portrait capture for phones, where the desktop one is too small to read. */
  phone?: readonly [width: number, height: number]
  sizes?: string
}

/** Light and dark captures. The one the theme hides stays lazy, so it is never downloaded. */
function ThemedShot({ name, alt, width = 2440, height = 1580, phone, sizes }: Shot) {
  return (['', '-dark'] as const).map((theme) => {
    const wide = getImageProps({ src: `/landing/${name}${theme}.webp`, alt, width, height, sizes }).props
    const tall = phone && getImageProps({
      src: `/landing/${name}-phone${theme}.webp`, alt: '', width: phone[0], height: phone[1], sizes: '100vw',
    }).props
    return (
      <picture key={name + theme} className={theme ? 'hidden dark:block' : 'dark:hidden'}>
        {tall && <source media="(max-width: 639px)" srcSet={tall.srcSet} sizes={tall.sizes} width={tall.width} height={tall.height} />}
        {/* eslint-disable-next-line @next/next/no-img-element -- getImageProps supplies the optimised sources */}
        <img {...wide} alt={alt} className="tour-image block h-auto w-full" />
      </picture>
    )
  })
}

export function ScreenshotFrame({ sizes = '(max-width: 1024px) 100vw, 640px', ...shot }: Shot) {
  const { name, alt, width = 2440, height = 1580 } = shot
  const [expanded, setExpanded] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const dark = useTheme().resolvedTheme === 'dark'
  return (
    <>
      <button type="button" aria-label={'Enlarge ' + alt} onClick={() => { setExpanded(true); dialog.current?.showModal() }}
        className="product-frame group relative block w-full cursor-zoom-in overflow-hidden text-left">
        <ThemedShot {...shot} sizes={sizes} />
        <span className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-black/60 text-white opacity-80 shadow-md backdrop-blur transition group-hover:scale-110 group-hover:opacity-100">
          <Maximize2 className="size-4" />
        </span>
      </button>
      <dialog ref={dialog} onClose={() => setExpanded(false)} aria-label={alt} className="product-zoom m-auto max-h-[95dvh] w-fit max-w-[96vw] overflow-auto rounded-2xl bg-transparent backdrop:bg-black/85"
        onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-zinc-950 px-4 py-2 text-white">
          <span className="min-w-0 text-xs sm:text-sm">{alt}</span>
          <button type="button" aria-label="Close preview" className="rounded-full bg-white/15 p-2" onClick={() => dialog.current?.close()}>
            <X className="size-5" />
          </button>
        </div>
        <div className="max-w-[96vw] overflow-auto overscroll-contain">
          {expanded && <Image src={`/landing/${name}${dark ? '-dark' : ''}.webp`} width={width} height={height} alt={alt} unoptimized
            className="w-[min(94vw,132dvh)] max-w-none min-w-[800px]" />}
        </div>
      </dialog>
    </>
  )
}
