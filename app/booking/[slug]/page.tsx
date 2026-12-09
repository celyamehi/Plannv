'use client'

import { isSalonBookable } from '@/lib/salon-bookable'
import { STAFF_COLUMNS } from '@/lib/staff-columns'
import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase/client'
import BookingFlow, { type EditingAppointment } from '@/components/booking/BookingFlow'
import { ArrowLeft } from 'lucide-react'

// Lien direct vers la réservation d'un salon (/booking/[slug]) et modification d'un rendez-vous.
// Le parcours lui-même est dans BookingFlow, le même que sur la page du salon.
export default function BookingPage({ params }: { params: { slug: string } }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const serviceId = searchParams.get('service')
  const appointmentId = searchParams.get('appointmentId')

  const [establishment, setEstablishment] = useState<any>(null)
  const [bookingOpen, setBookingOpen] = useState(true)
  const [services, setServices] = useState<any[]>([])
  const [staff, setStaff] = useState<any[]>([])
  const [editing, setEditing] = useState<EditingAppointment | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchData()
  }, [params.slug, appointmentId])

  const fetchData = async () => {
    try {
      const { data: estData } = await supabase
        .from('establishments')
        .select('*')
        .eq('slug', params.slug)
        .single()

      if (estData) {
        setEstablishment(estData)
        setBookingOpen(await isSalonBookable(supabase, estData.id))

        const { data: servicesData } = await supabase
          .from('services')
          .select('*')
          .eq('establishment_id', estData.id)
          .eq('is_active', true)
        setServices(servicesData || [])

        const { data: staffData } = await supabase
          .from('staff_members')
          .select(STAFF_COLUMNS)
          .eq('establishment_id', estData.id)
          .eq('is_active', true)
        setStaff(staffData || [])

        // Mode modification : on repart de la prestation et de la collaboratrice du rendez-vous
        if (appointmentId) {
          const { data, error } = await supabase.from('appointments').select('*').eq('id', appointmentId).single()
          if (error || !data) throw error || new Error('rendez-vous introuvable')
          setEditing({
            appointmentId,
            serviceId: data.service_id,
            staffId: data.staff_member_id,
            notes: data.client_notes || '',
          })
        }
      }
    } catch (error) {
      console.error('Erreur:', error)
      if (appointmentId) alert('Impossible de charger le rendez-vous à modifier')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-nude-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement...</p>
        </div>
      </div>
    )
  }

  // Abonnement du salon terminé : plus de nouvelle réservation (déplacer un rendez-vous existant reste possible)
  if (!bookingOpen && !appointmentId) {
    const tel = establishment?.phone
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-6 text-center space-y-4">
          <h1 translate="no" className="text-xl font-bold text-gray-900">{establishment?.name}</h1>
          <p className="text-gray-700">Ce salon ne prend pas de réservation en ligne pour le moment. Contactez-le directement.</p>
          {tel && <p className="text-lg font-semibold select-all">{tel}</p>}
          <Link href={`/establishments/${params.slug}`} className="inline-block text-nude-700 font-medium underline underline-offset-2">
            Retour à la fiche du salon
          </Link>
        </div>
      </div>
    )
  }

  if (!establishment) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <p className="text-gray-600">Salon introuvable.</p>
      </div>
    )
  }

  const galleryImages = Array.isArray(establishment?.gallery) ? establishment?.gallery : []
  const heroImage = establishment?.cover_image_url || galleryImages[0]

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="container mx-auto px-4 py-4">
          <Link href={`/establishments/${params.slug}`} className="flex items-center text-gray-600 hover:text-gray-900">
            <ArrowLeft className="w-5 h-5 mr-2" />
            Retour à l&apos;établissement
          </Link>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="max-w-2xl mx-auto">
          <h1 className="text-3xl font-bold mb-2">{editing ? 'Modifier le rendez-vous' : 'Réserver un rendez-vous'}</h1>
          <div className="flex items-center gap-4 mb-8">
            <div>
              <p translate="no" className="text-gray-600">{establishment?.name}</p>
              {establishment?.city && <p className="text-sm text-gray-500">{establishment.city}</p>}
            </div>
          </div>

          {heroImage && (
            <div className="mb-10 rounded-2xl overflow-hidden h-60">
              <img src={heroImage} alt={`Photo ${establishment?.name}`} className="w-full h-full object-cover" />
            </div>
          )}

          <BookingFlow
            key={`${params.slug}-${serviceId}-${appointmentId}`}
            establishment={establishment}
            services={services}
            staff={staff}
            initialServiceIds={serviceId ? [serviceId] : []}
            editing={editing}
            onComplete={(id) => router.push(`/booking/confirmation/${id}`)}
          />
        </div>
      </main>
    </div>
  )
}
