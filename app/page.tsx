'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Folder, Github, HardDrive } from 'lucide-react'
import { useVault } from '@/lib/vault-context'
import { CtaButtons } from '@/components/landing/cta-buttons'
import { Launcher } from '@/components/landing/launcher'
import { Reveal } from '@/components/landing/reveal'
import { ProductTour, ScreenshotFrame } from '@/components/landing/screenshot-frame'
import { Mascot } from '@/components/landing/mascot'
import { SiteHeader } from '@/components/landing/site-header'
import { SiteFooter } from '@/components/landing/site-footer'
import { isDesktopApp } from '@/lib/desktop'
import './landing.css'

export default function Home() {
  const router = useRouter()
  const { status } = useVault()
  const [desktop, setDesktop] = useState<boolean | null>(null)

  useEffect(() => { setDesktop(isDesktopApp()) }, [])
  useEffect(() => {
    if (status.state === 'ready') router.replace('/vault')
  }, [status.state, router])

  if (desktop === null) return null
  if (desktop) return <Launcher />

  return (
    <div className="landing-theme product-page min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main>
        <div className="caedora-hero overflow-clip pb-16 text-center sm:pb-28">
          <section className="hero-intro mx-auto flex max-w-6xl flex-col items-center px-5">
            <Mascot />
            <h1 className="mt-5 text-balance font-semibold">
              Your knowledge, <span className="block">open and entirely yours.</span>
            </h1>
            <p className="mt-5 max-w-[38rem] text-balance text-base leading-relaxed sm:text-xl">
              A second brain for your notes, projects and research.
              Connect ideas as you write and keep every page in Markdown.
            </p>
            <CtaButtons size="xl" className="mt-7" />
            <p className="text-muted-foreground mt-4 text-xs sm:text-sm">Free to start · Works offline · No account required</p>
          </section>
          <ProductTour />
        </div>

        <Reveal>
          <section id="okf" className="format-story">
            <div className="story-grid">
              <div>
                <p className="eyebrow">Open Knowledge Format</p>
                <h2>Readable today.<br />Portable tomorrow.</h2>
                <p className="story-copy">
                  Write a note, add a tag and link it to another page. Caedora keeps the text and its
                  details together in one Markdown file you can open in any text editor.
                </p>
                <a href="https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md" className="mt-6 inline-flex items-center gap-1 font-medium text-blue-300 hover:underline">
                  Read the specification <ArrowUpRight className="size-4" />
                </a>
              </div>
              <figure className="source-example">
                <figcaption>tide-pools.md</figcaption>
                <pre><code><span>---</span>{'\n'}<b>type:</b> Note{'\n'}<b>title:</b> Life between tides{'\n'}<b>tags:</b> [coast, fieldwork, ecology]{'\n'}<span>---</span>{'\n\n'}<strong>## A morning on the reef</strong>{'\n\n'}At low tide, the rocks below <em>[North Point](/north-point.md)</em> become a chain of tiny islands.</code></pre>
              </figure>
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section id="templates" className="story-grid">
            <div>
              <p className="eyebrow">Templates</p>
              <h2>Start with a little structure.</h2>
              <p className="story-copy">
                Plan a trip, keep a reading list or organise a project. Import a set of connected notes
                and dashboards, then make it your own.
              </p>
            </div>
            <ScreenshotFrame name="templates" alt="Caedora’s template library with nine ready-to-use collections" />
          </section>
        </Reveal>

        <Reveal>
          <section id="privacy" className="storage-story">
            <div className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
              <p className="eyebrow">Privacy</p>
              <h2>You decide where it lives.</h2>
              <div className="mt-12 grid gap-8 md:grid-cols-3">
                {[
                  { icon: HardDrive, title: 'In your browser', body: 'Start instantly on this device. Export a copy before clearing your browser data.' },
                  { icon: Folder, title: 'In a local folder', body: 'Read and edit your files offline. Open the same folder in your other tools.' },
                  { icon: Github, title: 'On GitHub', body: 'Connect your own repository to keep a history of changes and work across devices.' },
                ].map(({ icon: Icon, title, body }) => (
                  <div key={title} className="border-t border-current/15 pt-6">
                    <Icon className="mb-5 size-7 text-primary" strokeWidth={1.6} />
                    <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
                    <p className="text-muted-foreground mt-2 leading-relaxed">{body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section id="argus" className="story-grid">
            <div className="lg:order-last">
              <p className="eyebrow">Argus AI &amp; MCP</p>
              <h2>Ask questions.<br />Follow the sources.</h2>
              <p className="story-copy">
                Use Argus on desktop or connect Codex and Claude through MCP. Ask for a project
                summary with links to the original notes so you can check the details yourself.
              </p>
              <p className="text-muted-foreground mt-4 text-sm leading-relaxed">
                External assistants may send retrieved text to their model provider. Setup starts with read-only tools.
              </p>
            </div>
            <ScreenshotFrame name="assistant" alt="Read-only Codex and Claude setup in Caedora" />
          </section>
        </Reveal>

        <Reveal>
          <section id="pricing" className="storage-story px-5 py-24 text-center sm:py-32">
            <p className="eyebrow">Pricing</p>
            <h2>Start your vault for free.</h2>
            <p className="story-copy mx-auto max-w-xl text-balance">
              Write, search, link and export your notes for $0. No account required.
              Optional paid features are planned.
            </p>
            <CtaButtons className="mx-auto mt-9 w-fit" />
          </section>
        </Reveal>
      </main>
      <SiteFooter />
    </div>
  )
}
