'use client'

import { clientStepLabel } from '@/lib/appointment-step'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import Link from 'next/link'
import { Calendar, Clock, MapPin, Star } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
// import { getFullName } from '@/lib/utils/profile' // Plus nécessaire avec profiles unifiée

// Vérifier si on est côté client
const isClient = typeof window !== 'undefined'

export default function DashboardPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<any>(null)
  const [upcomingAppointments, setUpcomingAppointments] = useState<any[]>([])
  const [favoritesCount, setFavoritesCount] = useState(0)
  const [visitedSalonsCount, setVisitedSalonsCount] = useState(0)
  const [thisMonthCount, setThisMonthCount] = useState(0)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    if (isClient) {
      checkAuth()
    }

    return () => setMounted(false)
  }, [isClient])

  const checkAuth = async () => {
    try {
      if (!isClient) return

      console.log('🔍 DASHBOARD - Vérification authentification...')
      console.log('🔍 DASHBOARD - URL actuelle:', window.location.href)

      // Vérifier l'authentification
      const { data: { session } } = await supabase.auth.getSession()

      console.log('🔍 DASHBOARD - Session:', session ? 'trouvée' : 'non trouvée')

      if (!session) {
        console.log('❌ DASHBOARD - Pas de session, redirection vers login')
        console.log('🔍 DASHBOARD - Redirection vers /login depuis:', window.location.pathname)
        router.push('/login')
        return
      }

      // Récupérer le profil utilisateur depuis la table profiles
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('user_type, full_name, email')
        .eq('id', session.user.id)
        .single()

      console.log('🔍 DASHBOARD - Profil:', profileData)

      if (profileError || !profileData) {
        console.log('❌ DASHBOARD - Erreur récupération profil:', profileError)
        console.log('🔍 DASHBOARD - Redirection vers /setup-profile')
        router.push('/setup-profile')
        return
      }

      // Si l'utilisateur est un professionnel, rediriger vers le dashboard pro
      if (profileData.user_type === 'professional' || profileData.user_type === 'admin') {
        console.log('🔄 DASHBOARD - Utilisateur professionnel, redirection vers dashboard pro')
        router.replace(profileData.user_type === 'admin' ? '/admin' : '/professional/pro-dashboard')
        return
      }

      // Le profil est déjà récupéré, on le stocke
      console.log('✅ DASHBOARD - Client confirmé')

      setProfile({
        ...profileData,
        email: session.user.email
      })

      // Récupérer les rendez-vous à venir (uniquement les non annulés)
      const today = new Date().toISOString().split('T')[0]
      const currentTime = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

      console.log('🔍 DASHBOARD - Fetching appointments for:', session.user.id)
      console.log('🔍 DASHBOARD - Date reference:', today)

      const { data: appointmentsData, error: fetchError } = await supabase
        .from('appointments')
        .select(`
          *,
          establishment:establishments(name, address, city, slug),
          service:services(name, duration, price),
          staff_member:staff_members(first_name, last_name)
        `)
        .eq('client_id', session.user.id)
        .neq('status', 'cancelled') // Exclure les rendez-vous annulés
        .gte('appointment_date', today) // Date >= aujourd'hui
        .order('appointment_date', { ascending: true })
        .order('start_time', { ascending: true })

      if (fetchError) {
        console.error('❌ DASHBOARD - Fetch error:', fetchError)
      } else {
        console.log('✅ DASHBOARD - Raw appointments found:', appointmentsData?.length)
        console.log('✅ DASHBOARD - Raw data:', appointmentsData)
      }

      // Filtrer côté client pour être sûr (exclure les RDV d'aujourd'hui déjà passés)
      const validAppointments = (appointmentsData || []).filter(apt => {
        if (apt.appointment_date > today) return true
        if (apt.appointment_date === today) {
          return apt.start_time >= currentTime
        }
        return false
      })

      console.log('✅ DASHBOARD - Valid appointments after filter:', validAppointments.length)
      setUpcomingAppointments(validAppointments.slice(0, 5))

      // Récupérer le nombre de favoris
      const { count: favCount } = await supabase
        .from('favorites')
        .select('*', { count: 'exact', head: true })
        .eq('client_id', session.user.id)

      setFavoritesCount(favCount || 0)

      // Récupérer le nombre de salons visités (établissements uniques avec rendez-vous terminés)
      const { data: completedAppointments } = await supabase
        .from('appointments')
        .select('establishment_id')
        .eq('client_id', session.user.id)
        .eq('status', 'completed')

      const uniqueSalons = new Set(completedAppointments?.map(apt => apt.establishment_id) || [])
      setVisitedSalonsCount(uniqueSalons.size)

      // Récupérer le nombre de rendez-vous ce mois-ci (tous statuts sauf annulé)
      const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
      const endOfMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().split('T')[0]

      const { count: monthCount } = await supabase
        .from('appointments')
        .select('*', { count: 'exact', head: true })
        .eq('client_id', session.user.id)
        .neq('status', 'cancelled')
        .gte('appointment_date', startOfMonth)
        .lte('appointment_date', endOfMonth)

      setThisMonthCount(monthCount || 0)
    } catch (error) {
      console.error('❌ DASHBOARD - Erreur:', error)
      router.push('/login')
    } finally {
      setLoading(false)
    }
  }

  // Afficher un écran de chargement si on est en cours de chargement ou non monté
  if (loading || !mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-nude-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p>Chargement de votre espace personnel...</p>
        </div>
      </div>
    )
  }

  if (!profile) {
    return null
  }

  const fullName = profile.full_name || 'Utilisateur'

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="px-4 py-8 max-w-4xl">
        {/* Accueil + action principale */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-1">Bonjour {fullName}</h1>
            <p className="text-gray-600">Vos rendez-vous beauté, au même endroit.</p>
          </div>
          <Link href="/search" className="shrink-0">
            <Button className="w-full sm:w-auto bg-nude-700 hover:bg-nude-800">
              <Calendar className="w-4 h-4 mr-2" />
              Réserver un rendez-vous
            </Button>
          </Link>
        </div>

        {/* Prochains rendez-vous en premier */}
        <Card>
          <CardHeader>
            <CardTitle>Vos prochains rendez-vous</CardTitle>
          </CardHeader>
          <CardContent>
            {upcomingAppointments.length === 0 ? (
              <div className="text-center py-6">
                <Calendar className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600">Aucun rendez-vous à venir</p>
                <Link href="/search" className="inline-block mt-3 text-sm font-semibold text-nude-700 hover:underline">
                  Trouver un salon
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingAppointments.map((appointment: any) => (
                  <Link
                    key={appointment.id}
                    href="/client/appointments"
                    className="flex items-center justify-between p-4 border rounded-lg hover:border-nude-300 transition-colors"
                  >
                    <div className="flex items-center space-x-4">
                      <div className="text-sm">
                        <p className="font-medium">
                          {new Date(appointment.appointment_date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
                        </p>
                        <p className="text-gray-600">{String(appointment.start_time || '').slice(0, 5)}</p>
                      </div>
                      <div>
                        <p className="font-medium">{appointment.service?.name}</p>
                        <p translate="no" className="text-sm text-gray-600">{appointment.establishment?.name}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">{appointment.total_price ?? appointment.service?.price} DA</p>
                      <span className={`inline-block px-2 py-1 text-xs rounded-full ${appointment.status === 'confirmed'
                        ? 'bg-green-100 text-green-800'
                        : 'bg-yellow-100 text-yellow-800'
                        }`}>
                        {clientStepLabel(appointment)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Chiffres, en compact */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-6">
          {[
            { label: 'À venir', value: upcomingAppointments.length, icon: Calendar, href: '/client/appointments' },
            { label: 'Ce mois-ci', value: thisMonthCount, icon: Clock, href: '/client/appointments' },
            { label: 'Favoris', value: favoritesCount, icon: Star, href: '/client/favorites' },
            { label: 'Salons visités', value: visitedSalonsCount, icon: MapPin, href: '/client/history' },
          ].map((item) => (
            <Link key={item.label} href={item.href} className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between hover:border-nude-300 transition-colors">
              <div>
                <p className="text-xs text-gray-500">{item.label}</p>
                <p className="text-xl font-bold">{item.value}</p>
              </div>
              <item.icon className="w-5 h-5 text-nude-600" />
            </Link>
          ))}
        </div>
      </main>
    </div>
  )
}
