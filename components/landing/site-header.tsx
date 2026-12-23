import Link from 'next/link'
import Image from 'next/image'
import { Github } from 'lucide-react'
import { AccountLink } from '@/components/account/account-link'
import { ModeToggle } from '@/components/mode-toggle'
import { MobileNav } from './mobile-nav'
import { REPOSITORY_URL } from '@/lib/downloads'

const LINKS = [
  { href: '/#features', label: 'Features' },
  { href: '/#okf', label: 'OKF' },
  { href: '/#templates', label: 'Templates' },
  { href: '/#privacy', label: 'Privacy' },
  { href: '/#argus', label: 'Argus AI' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/download', label: 'Download' },
] as const

export function SiteHeader() {
  return (
    <header className="border-border/60 bg-background/80 sticky top-0 z-40 w-full border-b backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <Image src="/caedora-logo.png" alt="" width={28} height={28} priority />
          <span className="text-base font-semibold tracking-tight">Caedora</span>
        </Link>

        <nav className="hidden items-center gap-7 text-sm md:flex">
          {LINKS.map(({ href, label }) => (
            <Link key={href} href={href} className="text-muted-foreground hover:text-foreground transition">
              {label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <AccountLink />
          <a
            href={REPOSITORY_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub repository"
            title="GitHub repository"
            className="text-muted-foreground hover:text-foreground inline-flex size-9 items-center justify-center rounded-md transition"
          >
            <Github className="size-4" />
          </a>
          <ModeToggle />
          <MobileNav links={LINKS} />
        </div>
      </div>
    </header>
  )
}
