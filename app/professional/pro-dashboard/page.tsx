'use client'

import { appointmentStep, STEPS, type StepFields } from '@/lib/appointment-step'
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Plus,
  Check,
  X,
  MessageCircle,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  CalendarDays,
  UserPlus,
  Ban,
  CheckCircle2,
  Circle,
  Wallet,
} from 'lucide-react'
import { supabase } from '../../../lib/supabase/client'
import ProSidebar from '../../../components/layout/ProSidebar'
import SubscriptionBanner from '../../../components/SubscriptionBanner'
import BookingLinkCard from '../../../components/pro/BookingLinkCard'
import { buildReminderMessage, buildWhatsAppLink } from '../../../lib/whatsapp'
import { formatTime, isAppointmentPast } from '../../../lib/appointment-links'
import { formatDA } from '../../../lib/promo'

interface Apt {
  id: string
  appointment_date: string
  start_time: string
  status: string
  total_price: number | null
  guest_name: string | null
  guest_phone: string | null
  client_id: string | null
  created_at: string | null
  call_status?: string | null
  services?: { name: string; price: number } | null
  staff_members?: { first_name: string; last_name: string } | null
  client?: { full_name: string | null; phone: string | null }
}

const CANCELLED = ['cancelled', 'call_cancelled']

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function one<T>(v: T | T[] | null | undefined): T | null {
  return Array.isArray(v) ? v[0] ?? null : v ?? null
}
function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}

export default function ProDashboardPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<any>(null)
  const [establishment, setEstablishment] = useState<any>(null)
  const [appointments, setAppointments] = useState<Apt[]>([])
  const [previousClientKeys, setPreviousClientKeys] = useState<Set<string>>(new Set())
  const [revenue, setRevenue] = useState({ month: 0, previous: 0 })
  const [setup, setSetup] = useState({ services: 0, staff: 0, slots: 0 })
  const [loadError, setLoadError] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const load = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        router.push('/professionals/login')
        return
      }

      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('user_type, full_name, email, subscription_status, subscription_ends_at')
        .eq('id', session.user.id)
        .single()

      if (profileError || !profileData) {
        router.push('/setup-profile')
        return
      }
      if (profileData.user_type !== 'professional' && profileData.user_type !== 'admin') {
        router.push('/login')
        return
      }

      // Abonnement : bloquer si expiré ou suspendu (sauf admins)
      if (profileData.user_type === 'professional') {
        const status = profileData.subscription_status
        const endsAt = profileData.subscription_ends_at ? new Date(profileData.subscription_ends_at) : null
        if ((status === 'trial' || status === 'active') && endsAt && endsAt < new Date()) {
          await supabase.from('profiles').update({ subscription_status: 'expired' }).eq('id', session.user.id)
          router.push('/account-suspended')
          return
        }
        if (status === 'suspended' || status === 'expired') {
          router.push('/account-suspended')
          return
        }
      }

      const { data: establishments, error: salonError } = await supabase
        .from('establishments')
        .select('*')
        .eq('owner_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
      // Une erreur de lecture ne veut pas dire « pas de salon » : ne pas renvoyer vers l'inscription
      if (salonError) throw salonError
      const est = establishments?.[0]
      if (!est) {
        router.replace(profileData.user_type === 'admin' ? '/admin' : '/professionals/signup')
        return
      }
      setProfile(profileData)
      setEstablishment(est)

      const now = new Date()
      const startMonth = iso(new Date(now.getFullYear(), now.getMonth(), 1))
      const startPrevMonth = iso(new Date(now.getFullYear(), now.getMonth() - 1, 1))

      const [aptsRes, historyRes, txRes, servicesRes, staffRes] = await Promise.all([
        // RDV depuis le début du mois dernier (et tous les RDV à venir)
        supabase
          .from('appointments')
          .select(
            '*, services(name, price), staff_members(first_name, last_name)'
          )
          .eq('establishment_id', est.id)
          .gte('appointment_date', startPrevMonth)
          .order('appointment_date', { ascending: true })
          .order('start_time', { ascending: true }),
        // Clientes déjà venues avant ce mois (pour compter les nouvelles)
        supabase
          .from('appointments')
          .select('client_id, guest_phone')
          .eq('establishment_id', est.id)
          .lt('appointment_date', startMonth)
          .limit(5000),
        // Encaissements (caisse) du mois et du mois dernier
        supabase
          .from('transactions')
          .select('amount, created_at')
          .eq('establishment_id', est.id)
          .eq('payment_status', 'paid')
          .gte('created_at', `${startPrevMonth}T00:00:00`),
        supabase.from('services').select('id', { count: 'exact', head: true }).eq('establishment_id', est.id).eq('is_active', true),
        supabase.from('staff_members').select('id').eq('establishment_id', est.id).eq('is_active', true),
      ])

      const staffIds = (staffRes.data || []).map((s) => s.id)
      let slots = 0
      if (staffIds.length > 0) {
        const { count } = await supabase
          .from('availability_slots')
          .select('id', { count: 'exact', head: true })
          .in('staff_member_id', staffIds)
        slots = count || 0
      }
      setSetup({ services: servicesRes.count || 0, staff: staffIds.length, slots })

      // Nom + téléphone des clientes inscrites
      let apts: Apt[] = (aptsRes.data || []).map((a: any) => ({
        ...a,
        services: one(a.services),
        staff_members: one(a.staff_members),
      }))
      const clientIds = Array.from(new Set(apts.map((a) => a.client_id).filter((x): x is string => !!x)))
      if (clientIds.length > 0) {
        const { data: clients } = await supabase.from('profiles').select('id, full_name, phone').in('id', clientIds)
        const byId = new Map((clients || []).map((c) => [c.id, c]))
        apts = apts.map((a) => (a.client_id && byId.get(a.client_id) ? { ...a, client: byId.get(a.client_id) } : a))
      }
      setAppointments(apts)

      setPreviousClientKeys(
        new Set((historyRes.data || []).map((h: any) => h.client_id || h.guest_phone).filter(Boolean))
      )

      const thisMonth = startMonth.slice(0, 7)
      let month = 0
      let previous = 0
      ;(txRes.data || []).forEach((t: any) => {
        const m = iso(new Date(t.created_at)).slice(0, 7)
        if (m === thisMonth) month += Number(t.amount) || 0
        else previous += Number(t.amount) || 0
      })
      setRevenue({ month, previous })
    } catch (error) {
      console.error('Tableau de bord pro :', error)
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }

  // ---------- Données calculées ----------
  const today = iso(new Date())
  const tomorrow = iso(new Date(Date.now() + 86400000))
  const clientName = (a: Apt) => a.guest_name || a.client?.full_name || 'Cliente'
  const clientPhone = (a: Apt) => a.guest_phone || a.client?.phone || null
  const price = (a: Apt) => Number(a.total_price ?? a.services?.price ?? 0)

  const todayList = useMemo(
    () => appointments.filter((a) => a.appointment_date === today && !CANCELLED.includes(a.status)),
    [appointments, today]
  )
  const toConfirm = useMemo(
    () => appointments.filter((a) => a.status === 'pending' && !isAppointmentPast(a.appointment_date, a.start_time)),
    [appointments]
  )
  // Réservations prises ces dernières 48 h, encore à venir
  const recentBookings = useMemo(
    () =>
      appointments
        .filter(
          (a) =>
            a.status === 'confirmed' &&
            !!a.created_at &&
            Date.now() - new Date(a.created_at).getTime() < 48 * 3600 * 1000 &&
            !isAppointmentPast(a.appointment_date, a.start_time)
        )
        .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),
    [appointments]
  )
  const tomorrowList = useMemo(
    () => appointments.filter((a) => a.appointment_date === tomorrow && !CANCELLED.includes(a.status)),
    [appointments, tomorrow]
  )

  const kpis = useMemo(() => {
    const now = new Date()
    const thisMonth = today.slice(0, 7)
    const monday = new Date(now)
    monday.setDate(now.getDate() - ((now.getDay() + 6) % 7))
    const sunday = new Date(monday)
    sunday.setDate(monday.getDate() + 6)
    const weekStart = iso(monday)
    const weekEnd = iso(sunday)

    const week = appointments.filter(
      (a) => a.appointment_date >= weekStart && a.appointment_date <= weekEnd && !CANCELLED.includes(a.status)
    )
    const monthAll = appointments.filter((a) => a.appointment_date.slice(0, 7) === thisMonth)
    const monthCancelled = monthAll.filter((a) => CANCELLED.includes(a.status)).length
    const newClients = new Set(
      monthAll
        .filter((a) => !CANCELLED.includes(a.status))
        .map((a) => a.client_id || a.guest_phone)
        .filter((k): k is string => !!k && !previousClientKeys.has(k))
    ).size

    return {
      weekCount: week.length,
      weekOnline: week.filter((a) => a.client_id).length,
      cancelRate: monthAll.length ? Math.round((monthCancelled / monthAll.length) * 100) : 0,
      monthCancelled,
      newClients,
    }
  }, [appointments, previousClientKeys, today])

  const checklist = establishment
    ? [
        { label: 'Prestations', done: setup.services > 0, href: '/professional/pro-services' },
        { label: 'Équipe', done: setup.staff > 0, href: '/professional/pro-staff' },
        { label: 'Horaires', done: setup.slots > 0, href: '/professional/availability' },
        { label: 'Adresse sur la carte', done: !!(establishment.latitude && establishment.longitude), href: '/professional/establishment/settings' },
        {
          label: 'Photos du salon',
          done: !!(establishment.cover_image_url || (Array.isArray(establishment.gallery) && establishment.gallery.length > 0)),
          href: '/professional/establishment/settings',
        },
      ]
    : []
  const doneCount = checklist.filter((c) => c.done).length
  const canReceiveBookings = setup.staff > 0 && setup.services > 0

  // ---------- Actions ----------
  const setStatus = async (apt: Apt, status: 'confirmed' | 'cancelled') => {
    setBusyId(apt.id)
    const { error } = await supabase.from('appointments').update({ status }).eq('id', apt.id)
    setBusyId(null)
    if (error) {
      alert("Impossible de mettre à jour le rendez-vous : " + error.message)
      return
    }
    setAppointments((list) => list.map((a) => (a.id === apt.id ? { ...a, status } : a)))
  }

  const whatsappFor = (a: Apt, kind: 'reminder' | 'confirm') => {
    const message =
      kind === 'confirm'
        ? `Bonjour ${clientName(a)}, votre rendez-vous chez ${establishment?.name} pour ${a.services?.name || 'votre prestation'} le ${new Date(a.appointment_date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${formatTime(a.start_time)} est confirmé. À bientôt !`
        : buildReminderMessage({
            clientName: clientName(a),
            establishmentName: establishment?.name,
            serviceName: a.services?.name,
            appointmentDate: a.appointment_date,
            startTime: a.start_time,
          })
    return buildWhatsAppLink(clientPhone(a), message)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-nude-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-gray-700">Votre tableau de bord n&apos;a pas pu être chargé.</p>
        <button onClick={() => window.location.reload()} className="bg-nude-700 hover:bg-nude-800 text-white font-semibold px-4 py-2.5 rounded-xl">
          Réessayer
        </button>
      </div>
    )
  }

  const revenueChange = pctChange(revenue.month, revenue.previous)
  const firstName = (profile?.full_name || '').split(' ')[0]

  return (
    <ProSidebar>
      <div className="p-4 sm:p-6 lg:p-8 max-w-6xl space-y-5">
        <SubscriptionBanner compact />

        {/* En-tête */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-gray-500 capitalize">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Bonjour {firstName || 'et bienvenue'}</h1>
          </div>
          <Link
            href="/professional/appointments"
            className="inline-flex items-center gap-2 bg-nude-700 hover:bg-nude-800 text-white text-sm font-semibold px-4 py-2.5 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Nouveau rendez-vous
          </Link>
        </div>

        {/* Alerte bloquante : pas d'équipe ou pas de prestation */}
        {!canReceiveBookings && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-red-800">Vos clientes ne peuvent pas encore réserver</p>
              <p className="text-sm text-red-700 mt-0.5">
                {setup.staff === 0
                  ? 'Ajoutez au moins une collaboratrice (vous-même si vous travaillez seule), avec ses prestations et ses horaires.'
                  : 'Ajoutez au moins une prestation à votre catalogue.'}
              </p>
            </div>
            <Link
              href={setup.staff === 0 ? '/professional/pro-staff' : '/professional/pro-services'}
              className="shrink-0 text-center bg-red-600 hover:bg-red-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl"
            >
              {setup.staff === 0 ? 'Ajouter mon équipe' : 'Ajouter une prestation'}
            </Link>
          </div>
        )}

        {/* Lien de réservation */}
        {establishment?.slug && <BookingLinkCard slug={establishment.slug} name={establishment.name} />}

        {/* Aujourd'hui + demandes */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {/* À confirmer + demain (en premier sur téléphone) */}
          <div className="lg:col-span-2 lg:order-2 space-y-5">
            <section className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5">
              <h2 className="font-bold text-gray-900 mb-2">Nouvelles réservations</h2>
              {recentBookings.length === 0 ? (
                <p className="text-sm text-gray-500 py-3">Aucune nouvelle réservation depuis 48 h.</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {recentBookings.slice(0, 6).map((a) => (
                    <li key={a.id} className="py-2.5 flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {clientName(a)} ·{' '}
                          {a.appointment_date === today
                            ? "aujourd'hui"
                            : new Date(a.appointment_date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}{' '}
                          {formatTime(a.start_time)}
                        </p>
                        <p className="text-xs text-gray-500 truncate">{a.services?.name}</p>
                      </div>
                      <button
                        onClick={() => {
                          if (confirm(`Annuler le rendez-vous de ${clientName(a)} ? Pensez à prévenir la cliente.`)) setStatus(a, 'cancelled')
                        }}
                        disabled={busyId === a.id}
                        aria-label="Annuler le rendez-vous"
                        title="Annuler le rendez-vous"
                        className="w-9 h-9 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 flex items-center justify-center disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {recentBookings.length > 6 && (
                <Link href="/professional/appointments" className="mt-2 inline-block text-sm text-nude-700 font-medium hover:underline">
                  Voir les {recentBookings.length} réservations
                </Link>
              )}
            </section>

            {/* Anciennes demandes, créées avant la confirmation directe */}
            {toConfirm.length > 0 && (
            <section className="bg-white rounded-2xl border border-amber-300 p-4 sm:p-5">
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-bold text-gray-900">À confirmer</h2>
                {toConfirm.length > 0 && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                    {toConfirm.length} demande{toConfirm.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>
                <ul className="divide-y divide-gray-100">
                  {toConfirm.slice(0, 6).map((a) => (
                    <li key={a.id} className="py-2.5 flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {clientName(a)} ·{' '}
                          {a.appointment_date === today
                            ? "aujourd'hui"
                            : new Date(a.appointment_date).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}{' '}
                          {formatTime(a.start_time)}
                        </p>
                        <p className="text-xs text-gray-500 truncate">
                          {a.services?.name}
                          {a.client_id ? ' · réservé en ligne' : ''}
                        </p>
                      </div>
                      <button
                        onClick={() => setStatus(a, 'confirmed')}
                        disabled={busyId === a.id}
                        aria-label="Accepter"
                        title="Accepter"
                        className="w-9 h-9 rounded-lg border border-green-200 text-green-700 hover:bg-green-50 flex items-center justify-center disabled:opacity-50"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => {
                          if (confirm(`Refuser la demande de ${clientName(a)} ?`)) setStatus(a, 'cancelled')
                        }}
                        disabled={busyId === a.id}
                        aria-label="Refuser"
                        title="Refuser"
                        className="w-9 h-9 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-50 flex items-center justify-center disabled:opacity-50"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              {toConfirm.length > 6 && (
                <Link href="/professional/appointments" className="mt-2 inline-block text-sm text-nude-700 font-medium hover:underline">
                  Voir les {toConfirm.length} demandes
                </Link>
              )}
            </section>
            )}

            <section className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-gray-900">
                  Demain : {tomorrowList.length} rendez-vous
                </p>
                <p className="text-sm text-gray-500">
                  {tomorrowList.filter((a) => clientPhone(a)).length} rappel(s) WhatsApp à envoyer
                </p>
              </div>
              <Link
                href="/professional/pro-calls"
                className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50"
              >
                Rappels
                <ArrowRight className="w-4 h-4" />
              </Link>
            </section>
          </div>

          {/* Aujourd'hui */}
          <section className="lg:col-span-3 lg:order-1 bg-white rounded-2xl border border-gray-200 p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-bold text-gray-900">Aujourd&apos;hui</h2>
              <span className="text-sm text-gray-500">
                {todayList.length} RDV · {formatDA(todayList.reduce((s, a) => s + price(a), 0))}
              </span>
            </div>
            {todayList.length === 0 ? (
              <div className="py-8 text-center">
                <CalendarDays className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-500">Aucun rendez-vous aujourd&apos;hui.</p>
                <p className="text-xs text-gray-400 mt-1">Partagez votre lien pour remplir votre agenda.</p>
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {todayList.map((a) => {
                  const past = isAppointmentPast(a.appointment_date, a.start_time)
                  const wa = a.status === 'pending' || a.status === 'confirmed' ? whatsappFor(a, 'reminder') : null
                  return (
                    <li key={a.id} className={`py-3 flex items-center gap-3 ${past ? 'opacity-60' : ''}`}>
                      <span className="w-12 text-sm font-bold text-gray-900">{formatTime(a.start_time)}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 truncate">{clientName(a)}</p>
                        <p className="text-xs text-gray-500 truncate">
                          {a.services?.name}
                          {a.staff_members ? ` · ${a.staff_members.first_name}` : ''}
                          {` · ${formatDA(price(a))}`}
                        </p>
                      </div>
                      <StatusPill apt={a} />
                      {wa && !past && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`WhatsApp ${clientName(a)}`}
                          title="Envoyer un message WhatsApp"
                          className="w-9 h-9 rounded-lg border border-green-200 text-green-700 hover:bg-green-50 flex items-center justify-center shrink-0"
                        >
                          <MessageCircle className="w-4 h-4" />
                        </a>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            <Link href="/professional/appointments?view=planning" className="mt-3 inline-flex items-center gap-1 text-sm text-nude-700 font-medium hover:underline">
              Ouvrir le planning
              <ArrowRight className="w-4 h-4" />
            </Link>
          </section>
        </div>

        {/* Chiffres clés */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Kpi
            icon={Wallet}
            label="Encaissé ce mois"
            value={formatDA(revenue.month)}
            hint={
              revenueChange === null ? (
                <span className="text-gray-500">via la caisse</span>
              ) : (
                <span className={`inline-flex items-center gap-1 ${revenueChange >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                  {revenueChange >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {revenueChange >= 0 ? '+' : ''}
                  {revenueChange} % vs mois dernier
                </span>
              )
            }
          />
          <Kpi
            icon={CalendarDays}
            label="RDV cette semaine"
            value={String(kpis.weekCount)}
            hint={<span className="text-gray-500">dont {kpis.weekOnline} réservé(s) en ligne</span>}
          />
          <Kpi
            icon={Ban}
            label="Annulations ce mois"
            value={`${kpis.cancelRate} %`}
            hint={<span className="text-gray-500">{kpis.monthCancelled} rendez-vous annulé(s)</span>}
          />
          <Kpi
            icon={UserPlus}
            label="Nouvelles clientes"
            value={String(kpis.newClients)}
            hint={<span className="text-gray-500">ce mois-ci</span>}
          />
        </div>

        {/* Profil à compléter */}
        {doneCount < checklist.length && (
          <section className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-bold text-gray-900">
                Votre page est complète à {Math.round((doneCount / checklist.length) * 100)} %
              </h2>
              <span className="text-sm text-gray-500">
                {doneCount} / {checklist.length}
              </span>
            </div>
            <div className="h-1.5 bg-gray-100 rounded-full mb-3">
              <div className="h-1.5 bg-nude-600 rounded-full" style={{ width: `${(doneCount / checklist.length) * 100}%` }} />
            </div>
            <div className="flex flex-wrap gap-2">
              {checklist.map((c) =>
                c.done ? (
                  <span key={c.label} className="inline-flex items-center gap-1.5 text-sm text-green-700 px-2.5 py-1">
                    <CheckCircle2 className="w-4 h-4" />
                    {c.label}
                  </span>
                ) : (
                  <Link
                    key={c.label}
                    href={c.href}
                    className="inline-flex items-center gap-1.5 text-sm text-gray-700 px-2.5 py-1 rounded-lg border border-dashed border-gray-300 hover:border-nude-400 hover:text-nude-700"
                  >
                    <Circle className="w-4 h-4" />
                    {c.label}
                  </Link>
                )
              )}
            </div>
          </section>
        )}
      </div>
    </ProSidebar>
  )
}

function Kpi({ icon: Icon, label, value, hint }: { icon: any; label: string; value: string; hint: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-gray-500">{label}</p>
        <Icon className="w-4 h-4 text-nude-600" />
      </div>
      <p className="text-xl sm:text-2xl font-bold text-gray-900 mt-1">{value}</p>
      <p className="text-xs mt-0.5">{hint}</p>
    </div>
  )
}

function StatusPill({ apt }: { apt: StepFields }) {
  const { label, badge: cls } = STEPS[appointmentStep(apt)]
  return <span className={`hidden sm:inline-block text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${cls}`}>{label}</span>
}
