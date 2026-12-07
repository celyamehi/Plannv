'use client'

// Barre du haut des pages de connexion / inscription : logo cliquable (retour accueil) + action secondaire.
import Image from 'next/image'
import { ArrowLeft } from 'lucide-react'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'

export default function AuthTopBar({
  onNavigate,
  backLabel,
  onBack,
}: {
  /** Navigation vers une page (permet d'intercepter si une inscription est en cours) */
  onNavigate: (href: string) => void
  backLabel?: string
  onBack?: () => void
}) {
  return (
    <header className="bg-white border-b border-gray-100">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault()
            onNavigate('/')
          }}
          className="flex items-center"
          aria-label="Kalendo, retour à l'accueil"
        >
          <Image src="/logo.png" alt="Kalendo" width={140} height={48} className="h-10 w-auto" priority />
        </a>
        <div className="flex items-center gap-3">
        <LanguageSwitcher />
        <button
          type="button"
          onClick={onBack ?? (() => onNavigate('/'))}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          {backLabel ?? "Retour à l'accueil"}
        </button>
        </div>
      </div>
    </header>
  )
}
