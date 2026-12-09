"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { Menu, X } from "lucide-react"
import { supabase } from "@/lib/supabase/client"
import { homePath } from "@/lib/home-path"
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'
import NotificationBell from '@/components/notifications/NotificationBell'

interface MainHeaderProps {
  transparent?: boolean
}

export default function MainHeader({ transparent = false }: MainHeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  // Espace du compte connecté (null = personne n'est connecté)
  const [home, setHome] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    const load = async (userId?: string) => {
      const path = userId ? (await homePath(supabase, userId)) || '/login' : null
      if (active) setHome(path)
    }
    supabase.auth.getSession().then(({ data: { session } }) => load(session?.user.id))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Différé : Supabase déconseille d'appeler la base dans ce rappel
      setTimeout(() => load(session?.user.id), 0)
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  return (
    <header className={`fixed top-0 left-0 right-0 z-50 ${transparent ? 'bg-transparent' : 'bg-white/90 backdrop-blur-xl border-b border-nude-200'}`}>
      <div className="container mx-auto px-4 py-4 flex items-center justify-between">
        {/* Logo */}
        <Link href="/" className="flex items-center">
          <Image
            src="/logo.png"
            alt="Kalendo"
            width={220}
            height={75}
            className="h-16 w-auto"
            priority
          />
        </Link>

        {/* Navigation */}
        <nav className="hidden md:flex items-center space-x-1">
          {[
            { href: "/search", label: "Trouver un salon" },
            { href: "/#how-it-works", label: "Comment ça marche ?" },
            { href: "/#professionals", label: "Pour les professionnels" },
            { href: "/nos-offres", label: "Nos offres" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="group relative px-4 py-2 text-gray-600 hover:text-nude-700 font-medium transition-all duration-300 hover:-translate-y-0.5 rounded-xl hover:bg-nude-50"
            >
              {item.label}
              {/* Underline animée qui glisse depuis la gauche */}
              <span className="absolute bottom-0.5 left-4 right-4 h-[2px] bg-gradient-to-r from-nude-500 to-warm-500 rounded-full scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-left" />
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center space-x-3">
          {home && <NotificationBell />}
          <LanguageSwitcher />
          {/* Menu hamburger - visible uniquement sur mobile */}
          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            data-guide="menu-mobile"
            aria-label="Menu"
            className="md:hidden p-2 text-gray-600 hover:text-nude-600 transition-colors"
          >
            {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>

          {/* Connexion - caché sur mobile */}
          <Link
            href={home || '/login'}
            data-guide="connexion"
            className="hidden sm:inline-flex text-gray-600 hover:text-nude-600 font-medium transition-colors"
          >
            {home === '/professionals/signup' ? 'Terminer mon inscription' : home ? 'Mon espace' : 'Connexion'}
          </Link>
          
          {/* Ajouter mon salon - caché sur mobile, visible sur tablette+ */}
          <Link
            href="/professionals/signup"
            data-guide="ajouter-salon"
            className="hidden sm:inline-flex px-5 py-2.5 bg-gradient-to-r from-nude-600 to-nude-500 text-white rounded-full font-medium hover:shadow-lg hover:shadow-nude-200 hover:scale-105 transition-all duration-300 text-sm"
          >
            Ajouter mon salon
          </Link>
        </div>
      </div>

      {/* Menu mobile */}
      {isMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 bg-white/95 backdrop-blur-xl border-b border-nude-200 shadow-lg">
          <div className="container mx-auto px-4 py-4 space-y-3">
            {/* Navigation mobile */}
            <Link
              href="/search"
              onClick={() => setIsMenuOpen(false)}
              className="block text-gray-600 hover:text-nude-600 font-medium transition-colors py-2"
            >
              Trouver un salon
            </Link>
            <Link
              href="/#how-it-works"
              onClick={() => setIsMenuOpen(false)}
              className="block text-gray-600 hover:text-nude-600 font-medium transition-colors py-2"
            >
              Comment ça marche ?
            </Link>
            <Link
              href="/#professionals"
              onClick={() => setIsMenuOpen(false)}
              className="block text-gray-600 hover:text-nude-600 font-medium transition-colors py-2"
            >
              Pour les professionnels
            </Link>
            <Link
              href="/nos-offres"
              onClick={() => setIsMenuOpen(false)}
              className="block text-gray-600 hover:text-nude-600 font-medium transition-colors py-2"
            >
              Nos offres
            </Link>
            
            {/* Séparateur */}
            <div className="border-t border-nude-200 pt-3"></div>
            
            {/* Actions mobile */}
            <Link
              href={home || '/login'}
              onClick={() => setIsMenuOpen(false)}
              className="block text-gray-600 hover:text-nude-600 font-medium transition-colors py-2"
            >
              {home === '/professionals/signup' ? 'Terminer mon inscription' : home ? 'Mon espace' : 'Connexion'}
            </Link>
            <Link
              href="/professionals/signup"
              onClick={() => setIsMenuOpen(false)}
              className="block w-full px-5 py-2.5 bg-gradient-to-r from-nude-600 to-nude-500 text-white rounded-full font-medium hover:shadow-lg hover:shadow-nude-200 hover:scale-105 transition-all duration-300 text-sm text-center"
            >
              Ajouter mon salon
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}
