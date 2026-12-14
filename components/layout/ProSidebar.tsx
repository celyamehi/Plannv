'use client'

import NotificationBell from '@/components/notifications/NotificationBell'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter, usePathname } from 'next/navigation'
import { supabase } from '../../lib/supabase/client'
import {
  LayoutDashboard,
  Calendar,
  Scissors,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Clock,
  Store,
  Wallet,
  MessageCircle,
  Plus,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  Contact,
} from 'lucide-react'
import { Button } from '../ui/button'
import ProBottomNav from './ProBottomNav'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'
import GuideTour from '@/components/guide/GuideTour'

interface ProSidebarProps {
  children?: React.ReactNode
}

type NavItem = {
  href: string
  label: string
  icon: any
  description: string
  badge?: number
  badgeTone?: 'warning' | 'neutral'
}

function initials(name?: string | null) {
  return (name || 'K').trim().charAt(0).toUpperCase()
}

// Pages accessibles à une employée : son planning, ses rappels, sa caisse et ses paramètres
const EMPLOYEE_HREFS = ['/professional/appointments', '/professional/pro-calls', '/professional/cash-register', '/professional/settings']

export default function ProSidebar({ children }: ProSidebarProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [user, setUser] = useState<any>(null)
  const [salon, setSalon] = useState<any>(null)
  const [isEmployee, setIsEmployee] = useState(false)
  const [counts, setCounts] = useState({ pending: 0, tomorrow: 0 })
  const [daysLeft, setDaysLeft] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  // Fermer automatiquement le menu mobile lors d'un changement de page
  useEffect(() => {
    setMobileMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    checkUser()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const checkUser = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return

      const { data: profileData } = await supabase
        .from('profiles')
        .select('user_type, full_name, email, business_name, avatar_url, subscription_status, subscription_ends_at')
        .eq('id', session.user.id)
        .single()
      if (!profileData) return
      // Abonnement terminé ou suspendu : toutes les pages du salon, pas seulement le tableau de bord
      if (profileData.user_type === 'professional') {
        const ended = profileData.subscription_ends_at && new Date(profileData.subscription_ends_at) < new Date()
        if (['suspended', 'expired'].includes(profileData.subscription_status) || (['trial', 'active'].includes(profileData.subscription_status) && ended)) {
          window.location.replace('/account-suspended')
          return
        }
      }
      setUser({ ...profileData, role: profileData.user_type })

      if (profileData.subscription_ends_at && (profileData.subscription_status === 'trial' || profileData.subscription_status === 'active')) {
        const d = Math.ceil((new Date(profileData.subscription_ends_at).getTime() - Date.now()) / 86400000)
        setDaysLeft(d > 0 ? d : 0)
      }

      const { data: est } = await supabase
        .from('establishments')
        .select('id, name, slug, city, cover_image_url, gallery')
        .eq('owner_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (!est) {
        // Pas de salon à son nom : peut-être une employée invitée
        const { data: mine } = await supabase.rpc('mes_collaboratrices')
        if (mine && mine.length > 0) setIsEmployee(true)
        return
      }
      setSalon(est)

      // Compteurs affichés dans le menu
      const pad = (n: number) => String(n).padStart(2, '0')
      const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
      const today = toIso(new Date())
      const tomorrow = toIso(new Date(Date.now() + 86400000))
      const [pendingRes, tomorrowRes] = await Promise.all([
        supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('establishment_id', est.id)
          .eq('status', 'pending')
          .gte('appointment_date', today),
        supabase
          .from('appointments')
          .select('id', { count: 'exact', head: true })
          .eq('establishment_id', est.id)
          .eq('appointment_date', tomorrow)
          .not('status', 'in', '(cancelled,no_show,completed)')
          .or('call_status.is.null,call_status.eq.no_answer'),
      ])
      setCounts({ pending: pendingRes.count || 0, tomorrow: tomorrowRes.count || 0 })
    } catch (error) {
      console.error('Erreur checkUser:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut()
      router.push('/')
    } catch (error) {
      console.error('Erreur logout:', error)
    }
  }

  const sections: { title: string; items: NavItem[] }[] = [
    {
      title: 'Au quotidien',
      items: [
        { href: '/professional/pro-dashboard', label: 'Tableau de bord', icon: LayoutDashboard, description: "Aujourd'hui, demandes, chiffres" },
        {
          href: '/professional/appointments',
          label: 'Planning',
          icon: Calendar,
          description: 'Rendez-vous et réservations',
          badge: counts.pending,
          badgeTone: 'warning',
        },
        {
          href: '/professional/pro-calls',
          label: 'Rappels clientes',
          icon: MessageCircle,
          description: 'Confirmer les RDV de demain',
          badge: counts.tomorrow,
          badgeTone: 'neutral',
        },
        { href: '/professional/cash-register', label: 'Caisse', icon: Wallet, description: 'Encaissements et recettes' },
        { href: '/professional/clients', label: 'Clientes', icon: Contact, description: 'Relances et liste noire' },
      ],
    },
    {
      title: 'Mon salon',
      items: [
        { href: '/professional/pro-services', label: 'Prestations et tarifs', icon: Scissors, description: 'Catalogue et promos' },
        { href: '/professional/pro-staff', label: 'Équipe', icon: Users, description: 'Collaboratrices et spécialités' },
        { href: '/professional/availability', label: 'Horaires', icon: Clock, description: 'Créneaux et congés' },
        { href: '/professional/establishment', label: 'Vitrine', icon: Store, description: 'Photos, avis, adresse' },
      ],
    },
    {
      title: 'Compte',
      items: [{ href: '/professional/settings', label: 'Paramètres', icon: Settings, description: 'Compte et sécurité' }],
    },
  ]

  // Une employée qui tape une autre adresse est renvoyée vers son planning
  useEffect(() => {
    if (!isEmployee || !pathname) return
    const allowed = EMPLOYEE_HREFS.some((h) => pathname === h || pathname.startsWith(h + '/'))
    if (!allowed) window.location.replace('/professional/appointments')
  }, [isEmployee, pathname])

  // Employée : son propre nom en haut (et non « Mon salon », qui est celui de la gérante)
  const headerName = salon?.name || (isEmployee ? user?.full_name : null) || user?.business_name || 'Mon salon'

  const visibleSections = isEmployee
    ? sections
        .filter((section) => section.title !== 'Mon salon')
        .map((section) => ({ ...section, items: section.items.filter((item) => EMPLOYEE_HREFS.includes(item.href)) }))
    : sections

  const isActive = (href: string) => pathname === href || (pathname?.startsWith(href + '/') ?? false)
  const salonPhoto = salon?.cover_image_url || (Array.isArray(salon?.gallery) ? salon.gallery[0] : null)

  const SalonCard = ({ compact = false }: { compact?: boolean }) =>
    compact ? (
      <div className="w-10 h-10 mx-auto rounded-xl overflow-hidden bg-nude-100 flex items-center justify-center text-nude-700 font-bold">
        {salonPhoto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={salonPhoto} alt={salon?.name || ''} className="w-full h-full object-cover" />
        ) : (
          initials(salon?.name || user?.business_name)
        )}
      </div>
    ) : (
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl overflow-hidden bg-nude-100 flex items-center justify-center text-nude-700 font-bold shrink-0">
          {salonPhoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={salonPhoto} alt={salon?.name || ''} className="w-full h-full object-cover" />
          ) : (
            initials(salon?.name || user?.business_name)
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p translate="no" className="text-sm font-bold text-gray-900 truncate">{headerName}</p>
          {salon?.slug ? (
            <a
              href={`/establishments/${salon.slug}`}
              data-guide="pro-voir-page"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-nude-700 hover:underline inline-flex items-center gap-1"
            >
              Voir ma page
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <p className="text-xs text-gray-500 truncate">{salon?.city}</p>
          )}
        </div>
      </div>
    )

  const NavLinks = ({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) => (
    <>
      {visibleSections.map((section) => (
        <div key={section.title} className="mb-4">
          {!collapsed && (
            <p className="px-3 mb-1 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">{section.title}</p>
          )}
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = item.icon
              const active = isActive(item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  data-guide={`nav-${item.href}`}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={`relative flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                    active ? 'bg-nude-50 text-nude-800 font-semibold' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  } ${collapsed ? 'justify-center' : ''}`}
                >
                  {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-nude-600" />}
                  <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-nude-700' : 'text-gray-400'}`} />
                  {!collapsed && (
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm truncate">{item.label}</span>
                      {onNavigate && <span className="block text-[11px] text-gray-400 truncate font-normal">{item.description}</span>}
                    </span>
                  )}
                  {!!item.badge && (
                    <span
                      className={`${collapsed ? 'absolute top-0.5 right-1' : ''} min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center ${
                        item.badgeTone === 'warning' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </>
  )

  if (loading) {
    return (
      <div className="flex h-screen">
        <div className="w-64 bg-gray-900 animate-pulse">
          <div className="h-16 bg-gray-800"></div>
          <div className="p-4 space-y-4">
            <div className="h-8 bg-gray-800 rounded"></div>
            <div className="h-8 bg-gray-800 rounded"></div>
            <div className="h-8 bg-gray-800 rounded"></div>
          </div>
        </div>
        <div className="flex-1 bg-gray-50 animate-pulse">
          <div className="h-16 bg-white border-b"></div>
          <div className="p-8">
            <div className="h-32 bg-white rounded-lg"></div>
          </div>
        </div>
      </div>
    )
  }

  if (!user || (user.user_type !== 'professional' && user.user_type !== 'admin')) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Accès non autorisé</h1>
          <p className="text-gray-600 mb-6">Cette page est réservée aux professionnels</p>
          <Button onClick={() => router.push('/login')}>
            Retour à l&apos;accueil
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <GuideTour tour="espace-pro" aboveBottomNav />
      {/* Sidebar Desktop */}
      <aside className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-white border-r border-gray-200 transition-all duration-300 hidden lg:flex lg:flex-col flex-shrink-0`}>
        <div className="h-16 flex items-center justify-between px-4 border-b border-gray-100 flex-shrink-0">
          {sidebarOpen && (
            <Link href="/professional/pro-dashboard" className="flex items-center">
              <Image src="/logo.png" alt="Kalendo" width={140} height={48} className="h-10 w-auto" />
            </Link>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className={`p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg ${sidebarOpen ? '' : 'mx-auto'}`}
            aria-label={sidebarOpen ? 'Réduire le menu' : 'Agrandir le menu'}
          >
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
        </div>

        <div className="px-4 pt-3 flex justify-start flex-shrink-0">
          <NotificationBell align="start" />
        </div>
        <div className="p-4 border-b border-gray-100 flex-shrink-0">
          <SalonCard compact={!sidebarOpen} />
          {sidebarOpen && (
            <Link
              href="/professional/appointments"
              className="mt-3 w-full inline-flex items-center justify-center gap-2 bg-nude-700 hover:bg-nude-800 text-white text-sm font-semibold px-3 py-2 rounded-lg"
            >
              <Plus className="w-4 h-4" />
              Nouveau rendez-vous
            </Link>
          )}
        </div>

        <nav className="flex-1 p-3 overflow-y-auto">
          <NavLinks collapsed={!sidebarOpen} />
        </nav>

        <div className="p-3 border-t border-gray-100 flex-shrink-0 space-y-2">
          {sidebarOpen && <LanguageSwitcher up />}
          {sidebarOpen && daysLeft !== null && user?.subscription_status === 'trial' && (
            <Link href="/nos-offres" className="block rounded-lg bg-gray-50 px-3 py-2 hover:bg-gray-100">
              <p className="text-xs text-gray-500">Essai gratuit</p>
              <p className="text-sm font-semibold text-gray-900">{daysLeft} jours restants</p>
            </Link>
          )}
          <div className={`flex items-center gap-2 ${sidebarOpen ? 'px-1' : 'justify-center'}`}>
            {sidebarOpen && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-gray-900 truncate">{user?.full_name}</p>
                <p className="text-[11px] text-gray-500 truncate">{user?.email}</p>
              </div>
            )}
            <button
              onClick={handleLogout}
              title="Déconnexion"
              aria-label="Déconnexion"
              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden relative">
        {/* Mobile Header avec bouton Menu Hamburger */}
        <header className="lg:hidden h-14 bg-white/95 backdrop-blur-md border-b border-gray-100 flex items-center justify-between px-3 flex-shrink-0 z-20">
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 text-gray-700 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer"
              aria-label="Ouvrir le menu du salon"
            >
              <Menu className="w-5 h-5 text-gray-800" />
            </button>
            <Link href="/professional/pro-dashboard" className="flex items-center">
              <Image src="/logo.png" alt="Kalendo" width={110} height={36} className="h-7 w-auto" />
            </Link>
          </div>

          <div className="flex items-center space-x-2">
            <NotificationBell />
            <LanguageSwitcher />
            <span translate="no" className="text-xs font-semibold text-gray-700 truncate max-w-[110px]">
              {headerName}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              title="Déconnexion"
              className="text-gray-400 hover:text-red-600 p-1.5 h-8 w-8"
            >
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </header>

        {/* Page Content avec padding bas pour la navigation smartphone */}
        <main className="flex-1 overflow-auto pb-24 lg:pb-0">
          {children}
        </main>

        {/* Barre de navigation inférieure smartphone */}
        <ProBottomNav onOpenMenu={() => setMobileMenuOpen(true)} />
      </div>

      {/* TIROIR MOBILE COULISSANT (DRAWER) - TOUTES LES PAGES SUR SMARTPHONE */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Arrière-plan flouté cliquable pour fermer */}
          <div 
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
            onClick={() => setMobileMenuOpen(false)}
          />

          {/* Panneau latéral coulissant */}
          <div className="relative w-4/5 max-w-xs bg-white h-full shadow-2xl flex flex-col z-10 animate-in slide-in-from-left duration-200">
            {/* Header du panneau */}
            <div className="h-16 flex items-center justify-between px-4 border-b border-gray-100 flex-shrink-0">
              <Link href="/professional/pro-dashboard" onClick={() => setMobileMenuOpen(false)} className="flex items-center">
                <Image src="/logo.png" alt="Kalendo" width={120} height={40} className="h-8 w-auto" />
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-gray-100 flex-shrink-0">
              <SalonCard />
              <Link
                href="/professional/appointments"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 bg-nude-700 text-white text-sm font-semibold px-3 py-2 rounded-lg"
              >
                <Plus className="w-4 h-4" />
                Nouveau rendez-vous
              </Link>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              <NavLinks onNavigate={() => setMobileMenuOpen(false)} />
            </div>

            {/* Footer avec bouton Déconnexion */}
            <div className="p-4 border-t border-gray-100 flex-shrink-0 bg-gray-50/50">
              <Button
                variant="ghost"
                onClick={() => {
                  setMobileMenuOpen(false)
                  handleLogout()
                }}
                className="w-full justify-start text-red-600 hover:bg-red-50 hover:text-red-700 rounded-xl"
              >
                <LogOut className="w-4 h-4 mr-3" />
                Déconnexion
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
