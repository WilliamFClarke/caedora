import Image from 'next/image'
import { ArrowUpRight, Folder, Github, HardDrive } from 'lucide-react'
import { CtaButtons } from '@/components/landing/cta-buttons'
import { HomeGate } from '@/components/landing/home-gate'
import { ProductTour, ScreenshotFrame } from '@/components/landing/screenshot-frame'
import { Mascot } from '@/components/landing/mascot'
import { SiteHeader } from '@/components/landing/site-header'
import { SiteFooter } from '@/components/landing/site-footer'
import './landing.css'

const HOMES = [
  { icon: HardDrive, title: 'In your browser', body: 'Start instantly on this device. Export a copy before clearing your browser data.' },
  { icon: Folder, title: 'In a local folder', body: 'Read and edit your files offline. Open the same folder in your other tools.' },
  { icon: Github, title: 'On GitHub', body: 'Connect your own repository to keep a history of changes and work across devices.' },
]

export default function Home() {
  return (
    <HomeGate>
      <div className="landing-theme product-page min-h-screen bg-background text-foreground">
        <SiteHeader />
        <main>
          <div className="caedora-hero overflow-clip pb-16 text-center sm:pb-28">
            <section className="hero-intro mx-auto flex max-w-6xl flex-col items-center px-5">
              <Mascot />
              <h1 className="mt-5 text-balance font-semibold sm:mt-7">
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
              <div className="file-pair">
                <figure className="source-example">
                  <figcaption>tide-pools.md</figcaption>
                  <pre><code><span>---</span>{'\n'}<b>type:</b> Note{'\n'}<b>title:</b> Life between tides{'\n'}<b>tags:</b> [coast, fieldwork, ecology]{'\n'}<span>---</span>{'\n\n'}<strong>## A morning on the reef</strong>{'\n\n'}At low tide, the rocks below <em>[North Point](/north-point.md)</em> become a chain of tiny islands.</code></pre>
                </figure>
                <figure className="rendered-example">
                  <figcaption>The same file in Caedora</figcaption>
                  <p className="rendered-title">Life between tides</p>
                  <p className="rendered-tags"><span>coast</span><span>fieldwork</span><span>ecology</span></p>
                  <p className="rendered-heading">A morning on the reef</p>
                  <p>At low tide, the rocks below <u>North Point</u> become a chain of tiny islands.</p>
                </figure>
              </div>
            </div>
          </section>

          <section id="templates" className="story-grid">
            <div>
              <p className="eyebrow">Templates</p>
              <h2>Start with a little structure.</h2>
              <p className="story-copy">
                Plan a trip, keep a reading list or organise a project. Import a set of connected notes
                and dashboards, then make it your own.
              </p>
            </div>
            <ScreenshotFrame name="templates" alt="Caedora’s template library with its ready-to-use collections" width={2232} height={1448} phone={[744, 1060]} />
          </section>

          <section id="privacy" className="storage-story">
            <div className="mx-auto max-w-[74rem] px-6 py-20 sm:py-28">
              <p className="eyebrow">Privacy</p>
              <h2>You decide where it lives.</h2>
              <div className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-3 md:gap-6">
                {HOMES.map(({ icon: Icon, title, body }) => (
                  <div key={title} className="home-card">
                    <span className="home-icon"><Icon className="size-6" strokeWidth={1.7} /></span>
                    <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
                    <p className="text-muted-foreground mt-2 leading-relaxed">{body}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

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
            <div className="mx-auto w-full max-w-[34rem]">
              <ScreenshotFrame name="assistant" alt="Read-only Codex and Claude setup in Caedora"
                width={1144} height={1448} sizes="(max-width: 600px) 100vw, 544px" />
            </div>
          </section>

          {/* Always dark, whichever theme the visitor uses. */}
          <section id="pricing" className="closing dark px-5 text-center text-foreground">
            <Image src="/caedora-logo.png" alt="" width={96} height={96} className="mx-auto mb-6 size-20 sm:size-24" />
            <p className="eyebrow">Pricing</p>
            <h2>Start your vault for free.</h2>
            <p className="story-copy mx-auto max-w-xl text-balance">
              Write, search, link and export your notes for $0. No account required.
              Optional paid features are planned.
            </p>
            <CtaButtons className="mx-auto mt-9 w-fit" />
          </section>
        </main>
        <SiteFooter />
      </div>
    </HomeGate>
  )
}
