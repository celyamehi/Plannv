import SiteFooter from '@/components/layout/SiteFooter'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'

const LEGAL_LINKS = [
  { href: '/cgu', label: "Conditions d'utilisation" },
  { href: '/confidentialite', label: 'Confidentialité' },
  { href: '/cookies', label: 'Cookies' },
  { href: '/mentions-legales', label: 'Mentions légales' },
]

export function LegalSection({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-lg font-bold text-gray-900 mb-3">{title}</h2>
      <div className="space-y-3 text-[15px] text-gray-700 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_a]:text-nude-700 [&_a]:underline">
        {children}
      </div>
    </section>
  )
}

export default function LegalLayout({
  title,
  updatedAt,
  intro,
  current,
  children,
}: {
  title: string
  updatedAt: string
  intro?: React.ReactNode
  current: string
  children: React.ReactNode
}) {
  return (
    <main className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <Link href="/" className="flex items-center">
            <Image src="/logo.png" alt="Kalendo" width={140} height={50} className="h-10 w-auto" />
          </Link>
          <Link href="/" className="flex items-center gap-2 text-sm text-gray-600 hover:text-nude-700">
            <ArrowLeft className="w-4 h-4" />
            Retour à l&apos;accueil
          </Link>
        </div>
      </header>

      <div className="container mx-auto px-4 max-w-3xl py-10 sm:py-14">
        <nav aria-label="Documents légaux" className="flex flex-wrap gap-2 mb-6">
          {LEGAL_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`text-sm px-3 py-1.5 rounded-full border ${
                current === l.href ? 'bg-nude-700 text-white border-nude-700' : 'bg-white text-gray-600 border-gray-200 hover:border-nude-300'
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-2">{title}</h1>
        <p className="text-sm text-gray-500 mb-6">Dernière mise à jour : {updatedAt}</p>
        {intro && <div className="text-gray-700 leading-relaxed mb-8">{intro}</div>}

        <div className="bg-white rounded-2xl border border-gray-100 p-6 sm:p-8 space-y-8">{children}</div>

        <p className="text-sm text-gray-500 mt-8 text-center">
          Une question ? Écrivez-nous à <a href="mailto:kalendodz@gmail.com" className="text-nude-700 underline">kalendodz@gmail.com</a>
        </p>
      </div>
      <SiteFooter />
    </main>
  )
}
