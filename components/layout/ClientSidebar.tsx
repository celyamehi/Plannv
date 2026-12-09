'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase/client'
import {
    LayoutDashboard,
    Calendar,
    Search,
    Heart,
    User,
    Settings,
    LogOut,
    Menu,
    X,
    History,
    Plus,
    PanelLeftClose,
    PanelLeftOpen,
    AlertCircle,
    Clock
} from 'lucide-react'
import { Button } from '../ui/button'
import LanguageSwitcher from '@/components/i18n/LanguageSwitcher'
import NotificationBell from '@/components/notifications/NotificationBell'
import GuideTour from '@/components/guide/GuideTour'

export default function ClientSidebar({ children }: { children: React.ReactNode }) {
    const router = useRouter()
    const pathname = usePathname()
    const [sidebarOpen, setSidebarOpen] = useState(true)
    const [user, setUser] = useState<any>(null)
    const [nextApt, setNextApt] = useState<any>(null)
    const [upcomingCount, setUpcomingCount] = useState(0)
    const [favoritesCount, setFavoritesCount] = useState(0)

    useEffect(() => {
        checkUser()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const checkUser = async () => {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session) return
        const { data: profile } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single()
        setUser(profile)

        const pad = (n: number) => String(n).padStart(2, '0')
        const d = new Date()
        const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
        const [aptRes, favRes] = await Promise.all([
            supabase
                .from('appointments')
                .select('id, appointment_date, start_time, status, establishment:establishments(name), service:services(name)', { count: 'exact' })
                .eq('client_id', session.user.id)
                .gte('appointment_date', today)
                .in('status', ['pending', 'confirmed'])
                .order('appointment_date', { ascending: true })
                .order('start_time', { ascending: true })
                .limit(1),
            supabase.from('favorites').select('id', { count: 'exact', head: true }).eq('client_id', session.user.id),
        ])
        const first: any = aptRes.data?.[0]
        if (first) {
            setNextApt({
                ...first,
                establishment: Array.isArray(first.establishment) ? first.establishment[0] : first.establishment,
                service: Array.isArray(first.service) ? first.service[0] : first.service,
            })
        }
        setUpcomingCount(aptRes.count || 0)
        setFavoritesCount(favRes.count || 0)
    }

    const isActive = (href: string) => pathname === href || (pathname?.startsWith(href + '/') ?? false)
    const sections = [
        {
            title: 'Mes réservations',
            items: [
                { href: '/client/dashboard', label: 'Tableau de bord', icon: LayoutDashboard, badge: 0 },
                { href: '/client/appointments', label: 'Mes rendez-vous', icon: Calendar, badge: upcomingCount },
                { href: '/client/history', label: 'Historique', icon: History, badge: 0 },
            ],
        },
        {
            title: 'Découvrir',
            items: [
                { href: '/client/search', label: 'Trouver un salon', icon: Search, badge: 0 },
                { href: '/client/favorites', label: 'Mes favoris', icon: Heart, badge: favoritesCount },
            ],
        },
        {
            title: 'Compte',
            items: [{ href: '/client/settings', label: 'Paramètres', icon: Settings, badge: 0 }],
        },
    ]
    const initials = (user?.full_name || user?.email || 'K')
        .split(' ')
        .map((w: string) => w.charAt(0))
        .slice(0, 2)
        .join('')
        .toUpperCase()

    const handleLogout = async () => {
        await supabase.auth.signOut()
        router.push('/login')
    }

    const menuItems = [
        {
            href: '/client/dashboard',
            label: 'Tableau de bord',
            icon: LayoutDashboard
        },
        {
            href: '/client/search',
            label: 'Rechercher',
            icon: Search
        },
        {
            href: '/client/appointments',
            label: 'Mes Rendez-vous',
            icon: Calendar
        },
        {
            href: '/client/favorites',
            label: 'Favoris',
            icon: Heart
        },
        {
            href: '/client/settings',
            label: 'Paramètres',
            icon: Settings
        }
    ]

    return (
        <div className="flex h-screen bg-gray-50">
            <GuideTour tour="espace-client" aboveBottomNav />
            {/* Sidebar Desktop */}
            <aside className={`${sidebarOpen ? 'w-64' : 'w-20'} bg-white border-r border-gray-200 transition-all duration-300 hidden lg:flex lg:flex-col flex-shrink-0`}>
                <div className="h-16 flex items-center justify-between px-4 border-b border-gray-100 flex-shrink-0">
                    {sidebarOpen && (
                        <Link href="/" className="flex items-center">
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
                {/* Profil + action principale */}
                <div className="p-4 border-b border-gray-100 flex-shrink-0">
                    <div className={`flex items-center gap-3 ${sidebarOpen ? '' : 'justify-center'}`}>
                        <div className="w-10 h-10 rounded-full bg-nude-100 text-nude-800 font-bold text-sm flex items-center justify-center shrink-0">
                            {initials}
                        </div>
                        {sidebarOpen && (
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-gray-900 truncate">{user?.full_name || 'Mon compte'}</p>
                                <Link href="/client/settings" className="text-xs text-nude-700 hover:underline">
                                    Modifier mon profil
                                </Link>
                            </div>
                        )}
                    </div>
                    {sidebarOpen && user && !user.phone && (
                        <Link
                            href="/client/settings"
                            className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800"
                        >
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            Ajoutez votre téléphone pour recevoir les rappels.
                        </Link>
                    )}
                    {sidebarOpen && (
                        <Link
                            href="/client/search"
                            data-guide="client-reserver"
                            className="mt-3 w-full inline-flex items-center justify-center gap-2 bg-nude-700 hover:bg-nude-800 text-white text-sm font-semibold px-3 py-2 rounded-lg"
                        >
                            <Plus className="w-4 h-4" />
                            Réserver un rendez-vous
                        </Link>
                    )}
                </div>

                {/* Navigation par groupes */}
                <nav className="flex-1 p-3 overflow-y-auto">
                    {sections.map((section) => (
                        <div key={section.title} className="mb-4">
                            {sidebarOpen && (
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
                                            title={sidebarOpen ? undefined : item.label}
                                            className={`relative flex items-center gap-3 px-3 py-2 rounded-lg transition-colors ${
                                                active ? 'bg-nude-50 text-nude-800 font-semibold' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                                            } ${sidebarOpen ? '' : 'justify-center'}`}
                                        >
                                            {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-nude-600" />}
                                            <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-nude-700' : 'text-gray-400'}`} />
                                            {sidebarOpen && <span className="flex-1 text-sm truncate">{item.label}</span>}
                                            {!!item.badge && (
                                                <span className={`${sidebarOpen ? '' : 'absolute top-0.5 right-1'} min-w-[20px] h-5 px-1.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold flex items-center justify-center`}>
                                                    {item.badge}
                                                </span>
                                            )}
                                        </Link>
                                    )
                                })}
                            </div>
                        </div>
                    ))}

                    {/* Prochain rendez-vous */}
                    {sidebarOpen && nextApt && (
                        <Link href="/client/appointments" className="block mt-2 rounded-xl border border-gray-200 p-3 hover:border-nude-300">
                            <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1">Prochain rendez-vous</p>
                            <p className="text-sm font-semibold text-gray-900 truncate">{nextApt.service?.name}</p>
                            <p translate="no" className="text-xs text-gray-500 truncate">{nextApt.establishment?.name}</p>
                            <p className="text-xs text-nude-700 mt-1 inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5" />
                                {new Date(nextApt.appointment_date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })} à{' '}
                                {String(nextApt.start_time || '').slice(0, 5)}
                            </p>
                        </Link>
                    )}
                </nav>

                <div className="p-3 border-t border-gray-100 flex-shrink-0 space-y-2">
                    {sidebarOpen && <LanguageSwitcher up />}
                    <button
                        onClick={handleLogout}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-gray-500 hover:text-red-600 hover:bg-red-50 ${sidebarOpen ? '' : 'justify-center'}`}
                    >
                        <LogOut className="w-4 h-4" />
                        {sidebarOpen && 'Déconnexion'}
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <div className="flex-1 flex flex-col overflow-hidden relative">
                {/* Mobile Header (Sans menu gauche, design smartphone moderne) */}
                <header className="lg:hidden h-14 bg-white/95 backdrop-blur-md border-b border-gray-100 flex items-center justify-between px-4 flex-shrink-0 z-20">
                    <Link href="/client/dashboard" className="flex items-center">
                        <Image src="/logo.png" alt="Kalendo" width={110} height={36} className="h-7 w-auto" />
                    </Link>
                    <div className="flex items-center space-x-2">
                        <NotificationBell />
                        <LanguageSwitcher />
                        <Link href="/client/settings" className="flex items-center gap-2">
                            <span className="w-7 h-7 rounded-full bg-nude-100 text-nude-800 text-[11px] font-bold flex items-center justify-center">{initials}</span>
                            <span className="text-xs font-semibold text-gray-700 truncate max-w-[110px]">{user?.full_name || 'Mon compte'}</span>
                        </Link>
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

                {/* Page Content avec padding bas pour la barre inférieure mobile */}
                <main className="flex-1 overflow-auto p-4 md:p-8 pb-24 lg:pb-8">
                    {children}
                </main>

                {/* Barre de navigation inférieure smartphone (exactement comme sur la photo) */}
                <nav
                    aria-label="Navigation mobile client"
                    className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-gray-200/80 shadow-[0_-4px_25px_rgba(0,0,0,0.06)] lg:hidden transition-all duration-200"
                >
                    <div className="grid grid-cols-5 items-center px-1 py-1.5 max-w-md mx-auto">
                        {menuItems.map((item) => {
                            const Icon = item.icon
                            const active = pathname === item.href
                            const shortLabel = item.href === '/client/dashboard'
                                ? "Accueil"
                                : item.href === '/client/appointments'
                                ? "RDV"
                                : item.label

                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    data-guide={`nav-${item.href}`}
                                    className={`flex flex-col items-center justify-center py-1 px-1 rounded-xl transition-all duration-200 ${
                                        active
                                            ? "text-nude-600 font-semibold"
                                            : "text-gray-400 hover:text-gray-600 active:scale-95"
                                    }`}
                                >
                                    <div className="relative">
                                        <Icon
                                            className={`w-5 h-5 transition-transform duration-200 ${
                                                active ? "scale-110 stroke-[2.4] text-nude-600" : "stroke-[1.8]"
                                            }`}
                                        />
                                        {active && (
                                            <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-nude-600" />
                                        )}
                                    </div>
                                    <span
                                        className={`text-[10px] sm:text-[11px] mt-1 tracking-tight truncate max-w-full leading-tight ${
                                            active ? "font-bold text-nude-600" : "font-normal text-gray-500"
                                        }`}
                                    >
                                        {shortLabel}
                                    </span>
                                </Link>
                            )
                        })}
                    </div>
                </nav>
            </div>
        </div>
    )
}
