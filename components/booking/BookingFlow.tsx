'use client'

// Parcours de réservation complet : prestations (plusieurs possibles), collaboratrice pour chacune,
// date et heure, puis confirmation. Utilisé sur la page du salon (en place, sans changer d'adresse)
// et sur /booking/[slug] (liens directs, modification d'un rendez-vous).

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { format } from 'date-fns'
import { fr } from 'date-fns/locale'
import { Calendar as CalendarIcon, Check, Clock, Plus } from 'lucide-react'
import { BookingCalendar } from '@/components/booking/calendar'
import BookingConfirmationStep from '@/components/booking/BookingConfirmationStep'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { supabase } from '@/lib/supabase/client'
import { normalizePhone } from '@/lib/phone'
import { effectivePrice, formatDA, isPromoActive } from '@/lib/promo'
import { bookingErrorMessage } from '@/lib/booking-errors'
import { insertBookingAppointments, updateBookingAppointment, type BookingDraft, type BookingPrestation } from '@/lib/booking-appointments'

export interface FlowEstablishment {
  id: string
  name: string
  address: string
  city: string
  average_rating?: number
  total_reviews?: number
  [key: string]: any
}

/** Rendez-vous existant à modifier (lien « modifier » depuis Mes rendez-vous) */
export interface EditingAppointment {
  appointmentId: string
  serviceId: string
  staffId: string | null
  notes: string
}

export interface BookingFlowProps {
  establishment: FlowEstablishment
  /** Prestations actives du salon, telles que lues en base (promos incluses) */
  services: any[]
  /** Collaboratrices actives du salon */
  staff: any[]
  /** Prestations déjà choisies (ex. sur la fiche du salon) */
  initialServiceIds?: string[]
  editing?: EditingAppointment | null
  /** Appelé après une réservation réussie, avec le premier rendez-vous créé */
  onComplete?: (appointmentId: string) => void
  /** Affiche un bouton « Retour au salon » sur l'écran de confirmation */
  onClose?: () => void
}

interface FlowService {
  id: string
  name: string
  duration: number
  price: number
  original_price?: number
  description?: string | null
}

interface FlowStaff {
  id: string
  first_name: string
  last_name: string
  avatar_url?: string | null
  specialties: string[]
}

interface Confirmed {
  appointmentId: string
  prestations: BookingPrestation[]
  date: Date | null
  time: string | null
}

const STEP_LABELS = ['Prestations', 'Collaboratrice', 'Date & heure', 'Confirmation']

export default function BookingFlow({
  establishment,
  services: rawServices,
  staff: rawStaff,
  initialServiceIds = [],
  editing = null,
  onComplete,
  onClose,
}: BookingFlowProps) {
  // Prix réellement payé (promo incluse) ; l'ancien prix reste affiché barré
  const services: FlowService[] = useMemo(
    () =>
      rawServices.map((s) => {
        const price = Number(s.price) || 0
        const base = { id: s.id, name: s.name, duration: Number(s.duration) || 0, description: s.description }
        return isPromoActive(s)
          ? { ...base, price: effectivePrice(s), original_price: price }
          : { ...base, price }
      }),
    [rawServices]
  )

  const staffList: FlowStaff[] = useMemo(
    () =>
      rawStaff.map((m) => ({
        ...m,
        specialties: Array.isArray(m.specialties) ? m.specialties : m.specialties ? [m.specialties] : [],
      })),
    [rawStaff]
  )

  // Une prestation n'est réservable que si au moins une collaboratrice active la réalise
  const bookableServices = useMemo(
    () => services.filter((s) => staffList.some((m) => m.specialties.includes(s.id))),
    [services, staffList]
  )
  const eligibleStaff = (serviceId: string) => staffList.filter((m) => m.specialties.includes(serviceId))

  const [step, setStep] = useState<1 | 2 | 3 | 4>(editing ? 2 : 1)
  const [selectedIds, setSelectedIds] = useState<string[]>(() => (editing ? [editing.serviceId] : initialServiceIds))
  const [staffByService, setStaffByService] = useState<Record<string, string>>(() =>
    editing?.staffId ? { [editing.serviceId]: editing.staffId } : {}
  )
  const [date, setDate] = useState<Date | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [notes, setNotes] = useState(editing?.notes ?? '')
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [profilePhone, setProfilePhone] = useState<string | null>(null)
  const [phoneInput, setPhoneInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmed, setConfirmed] = useState<Confirmed | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (cancelled) return
      setIsLoggedIn(!!session)
      if (session) {
        const { data: me } = await supabase.from('profiles').select('phone').eq('id', session.user.id).single()
        if (!cancelled) setProfilePhone(normalizePhone(me?.phone))
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  // Prestations choisies, dans l'ordre de sélection
  const chosen = useMemo(
    () => selectedIds.map((id) => services.find((s) => s.id === id)).filter((s): s is FlowService => !!s),
    [selectedIds, services]
  )
  const allStaffed =
    chosen.length > 0 && chosen.every((s) => staffList.some((m) => m.id === staffByService[s.id]))
  const prestations: BookingPrestation[] = allStaffed
    ? chosen.map((service) => ({
        service,
        staff: staffList.find((m) => m.id === staffByService[service.id])!,
      }))
    : []
  const totalDuration = chosen.reduce((sum, s) => sum + s.duration, 0)
  const totalPrice = chosen.reduce((sum, s) => sum + s.price, 0)

  // Changer les prestations ou la collaboratrice invalide le créneau choisi (durée différente)
  const resetSlot = () => {
    setDate(null)
    setTime(null)
  }

  const toggleService = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds((ids) => ids.filter((x) => x !== id))
      setStaffByService((cur) => {
        const next = { ...cur }
        delete next[id]
        return next
      })
    } else {
      setSelectedIds((ids) => [...ids, id])
    }
    resetSlot()
  }

  const pickStaff = (serviceId: string, staffId: string) => {
    setStaffByService((cur) => ({ ...cur, [serviceId]: staffId }))
    resetSlot()
  }

  // Retirer une prestation depuis l'écran de confirmation (visiteuse non connectée)
  const removePrestation = (index: number) => {
    const removed = chosen[index]
    if (!removed) return
    const remaining = selectedIds.filter((x) => x !== removed.id)
    setSelectedIds(remaining)
    setStaffByService((cur) => {
      const next = { ...cur }
      delete next[removed.id]
      return next
    })
    resetSlot()
    setStep(remaining.length === 0 ? 1 : 3)
  }

  const finish = (appointmentId: string) => {
    setConfirmed({ appointmentId, prestations, date, time })
    onComplete?.(appointmentId)
  }

  // Confirmation pour une cliente déjà connectée (les visiteuses passent par BookingConfirmationStep)
  const confirm = async () => {
    if (!date || !time || !allStaffed) return
    setError(null)
    setSubmitting(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        setIsLoggedIn(false)
        return
      }

      // Sans numéro, le salon ne peut ni appeler ni envoyer de rappel WhatsApp
      let clientPhone = profilePhone
      if (!clientPhone) {
        clientPhone = normalizePhone(phoneInput)
        if (!clientPhone) {
          setError("Merci d'indiquer un numéro de téléphone valide (ex : 0551 23 45 67) pour que le salon puisse vous joindre.")
          return
        }
        const { error: phoneError } = await supabase
          .from('profiles')
          .update({ phone: clientPhone, updated_at: new Date().toISOString() })
          .eq('id', session.user.id)
        if (phoneError) console.warn('Téléphone non enregistré sur le profil:', phoneError.message)
        else setProfilePhone(clientPhone)
      }

      const draft: BookingDraft = {
        establishmentId: establishment.id,
        userId: session.user.id,
        prestations,
        date,
        time,
        notes,
        clientPhone,
      }
      if (editing) {
        const row = await updateBookingAppointment(editing.appointmentId, draft)
        finish(row.id)
      } else {
        const created = await insertBookingAppointments(draft)
        finish(created[0].id)
      }
    } catch (err) {
      console.error('Erreur réservation:', err)
      setError(bookingErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  if (confirmed) {
    return (
      <ConfirmedCard
        confirmed={confirmed}
        editing={!!editing}
        onClose={onClose}
      />
    )
  }

  const next = () => setStep((s) => (s < 4 ? ((s + 1) as 1 | 2 | 3 | 4) : s))
  const back = () => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : s))

  return (
    <div className="space-y-6">
      <Stepper step={step} />

      {/* ============ 1. PRESTATIONS ============ */}
      {step === 1 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-gray-900">Choisissez vos prestations</h2>
          {bookableServices.length === 0 ? (
            <p className="rounded-2xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
              Aucune prestation n&apos;est réservable en ligne pour le moment.
            </p>
          ) : (
            <div className="space-y-3">
              {bookableServices.map((s) => {
                const selected = selectedIds.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => toggleService(s.id)}
                    aria-pressed={selected}
                    className={`w-full text-left rounded-2xl bg-white p-4 sm:p-5 flex items-center gap-4 border-2 transition-all ${
                      selected ? 'border-gray-900 shadow-sm' : 'border-gray-200 hover:border-nude-300'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900">{s.name}</p>
                      {s.description && <p className="mt-1 text-sm text-gray-500 line-clamp-2">{s.description}</p>}
                      <p className="mt-1.5 text-sm text-gray-500">
                        {s.original_price ? (
                          <span className="line-through text-gray-400 mr-1.5">{formatDA(s.original_price)}</span>
                        ) : null}
                        {s.price > 0 ? (
                          <span className="font-bold text-nude-700">{formatDA(s.price)}</span>
                        ) : (
                          <span className="font-semibold text-gray-700">Sur devis</span>
                        )}
                        <span> · {s.duration} min</span>
                      </p>
                    </div>
                    <span
                      aria-hidden
                      className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${
                        selected ? 'bg-gray-900 text-white' : 'border border-gray-300 text-gray-900'
                      }`}
                    >
                      {selected ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </span>
                  </button>
                )
              })}
            </div>
          )}

          <StepFooter
            summary={chosen.length > 0 ? `${chosen.length} prestation${chosen.length > 1 ? 's' : ''} · ${totalDuration} min · ${formatDA(totalPrice)}` : 'Aucune prestation choisie'}
            nextLabel="Continuer"
            nextDisabled={chosen.length === 0}
            onNext={() => setStep(2)}
          />
        </section>
      )}

      {/* ============ 2. COLLABORATRICE ============ */}
      {step === 2 && (
        <section className="space-y-6">
          <h2 className="text-xl font-bold text-gray-900">Choisissez une collaboratrice</h2>
          {chosen.map((service) => (
            <div key={service.id} className="space-y-3">
              <p className="font-semibold text-gray-900">
                {service.name}
                <span className="ml-2 text-sm font-normal text-gray-500">{service.duration} min</span>
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {eligibleStaff(service.id).map((member) => {
                  const selected = staffByService[service.id] === member.id
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => pickStaff(service.id, member.id)}
                      aria-pressed={selected}
                      className={`rounded-2xl bg-white p-3 flex flex-col items-center gap-2 border-2 transition-all ${
                        selected ? 'border-gray-900 shadow-sm' : 'border-gray-200 hover:border-nude-300'
                      }`}
                    >
                      <span className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-nude-600 to-warm-600 flex items-center justify-center text-white font-bold">
                        {member.avatar_url ? (
                          <img src={member.avatar_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <span>
                            {member.first_name?.charAt(0)}
                            {member.last_name?.charAt(0) || ''}
                          </span>
                        )}
                      </span>
                      <span className="text-sm font-semibold text-gray-900 text-center truncate w-full">
                        {member.first_name} {member.last_name}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}

          <StepFooter onBack={back} nextLabel="Continuer" nextDisabled={!allStaffed} onNext={next} />
        </section>
      )}

      {/* ============ 3. DATE & HEURE ============ */}
      {step === 3 && prestations.length > 0 && (
        <section className="space-y-6">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Choisissez la date et l&apos;heure</h2>
            <p className="mt-1 text-sm text-gray-600">
              {prestations.length > 1
                ? `Les ${prestations.length} prestations s'enchaînent dans l'ordre choisi (${totalDuration} min au total).`
                : `Durée : ${totalDuration} min.`}
            </p>
          </div>

          <BookingCalendar
            staffMemberId={prestations[0].staff.id}
            serviceDuration={totalDuration}
            onSlotSelect={(d, t) => {
              setDate(d)
              setTime(t)
            }}
          />

          {date && time && (
            <p className="rounded-xl bg-nude-50 border border-nude-200 px-4 py-3 text-sm text-gray-800">
              Créneau choisi : <span className="font-semibold capitalize">{format(date, 'EEEE d MMMM yyyy', { locale: fr })}</span> à{' '}
              <span className="font-semibold">{time}</span>
            </p>
          )}

          <div>
            <label htmlFor="booking-notes" className="block text-sm font-medium mb-2">
              Notes (optionnel)
            </label>
            <Textarea
              id="booking-notes"
              placeholder="Informations complémentaires..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
            />
          </div>

          <StepFooter onBack={back} nextLabel="Continuer" nextDisabled={!date || !time} onNext={next} />
        </section>
      )}

      {/* ============ 4. CONFIRMATION ============ */}
      {step === 4 && date && time && prestations.length > 0 && (
        <section className="space-y-6">
          <h2 className="text-xl font-bold text-gray-900">4. Récapitulatif</h2>

          {!isLoggedIn ? (
            <BookingConfirmationStep
              establishment={establishment}
              prestations={prestations}
              selectedDate={date}
              selectedTime={time}
              notes={notes}
              onBack={() => setStep(3)}
              onAddService={() => setStep(1)}
              onRemovePrestation={removePrestation}
              onSuccess={finish}
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-3">
              {/* Détail des prestations, date et heure */}
              <div className="lg:col-span-2 space-y-4">
                <div className="rounded-2xl bg-white border border-gray-200 divide-y divide-gray-100">
                  {prestations.map((p) => (
                    <div key={p.service.id} className="p-5 flex justify-between gap-4">
                      <div className="min-w-0 space-y-1.5">
                        <p className="font-semibold text-gray-900">{p.service.name}</p>
                        <p className="flex items-center gap-1.5 text-sm text-gray-500">
                          <Clock className="w-4 h-4" />
                          {p.service.duration} min · avec {p.staff.first_name} {p.staff.last_name}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-gray-900">{formatDA(p.service.price)}</span>
                    </div>
                  ))}

                  <div className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 text-sm font-medium text-gray-900 capitalize">
                        <CalendarIcon className="w-4 h-4" />
                        {format(date, 'EEEE d MMMM', { locale: fr })} à {time}
                      </span>
                      <button type="button" onClick={() => setStep(3)} className="text-sm font-semibold text-nude-700 underline underline-offset-2">
                        Modifier
                      </button>
                    </div>
                    {!editing && (
                      <button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-2 text-sm font-semibold text-nude-700 hover:text-nude-800">
                        <Plus className="w-4 h-4" />
                        Ajouter une prestation à la suite
                      </button>
                    )}
                  </div>
                </div>

                {!profilePhone && (
                  <div>
                    <label htmlFor="booking-phone" className="block text-sm font-medium mb-2">
                      Votre numéro de téléphone *
                    </label>
                    <input
                      id="booking-phone"
                      type="tel"
                      placeholder="0551 23 45 67"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-nude-500"
                    />
                    <p className="text-xs text-gray-500 mt-1">Le salon l&apos;utilise pour confirmer et vous envoyer un rappel WhatsApp.</p>
                  </div>
                )}

                {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">{error}</div>}

                <Button type="button" variant="outline" onClick={() => setStep(3)} className="rounded-full px-6">
                  Précédent
                </Button>
              </div>

              {/* Récapitulatif : reste visible pendant la lecture */}
              <aside className="h-fit rounded-2xl bg-white border border-gray-200 p-5 space-y-4 lg:sticky lg:top-6">
                <div className="flex justify-between items-baseline">
                  <h3 className="font-bold text-gray-900">Récapitulatif</h3>
                  <span className="text-xs text-gray-500">
                    {prestations.length} prestation{prestations.length > 1 ? 's' : ''}
                  </span>
                </div>
                <div className="space-y-3 text-sm">
                  {prestations.map((p) => (
                    <div key={p.service.id} className="flex justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-gray-900 truncate">{p.service.name}</p>
                        <p className="text-gray-500">
                          {p.service.duration} min · {p.staff.first_name}
                        </p>
                      </div>
                      <span className="shrink-0 text-gray-900">{formatDA(p.service.price)}</span>
                    </div>
                  ))}
                  <p className="text-gray-500 capitalize">
                    {format(date, 'EEE d MMM', { locale: fr })} · {time}
                  </p>
                </div>
                <div className="flex justify-between items-baseline border-t border-gray-200 pt-4">
                  <span className="font-semibold text-gray-900">Total</span>
                  <span className="text-lg font-extrabold text-gray-900">{formatDA(totalPrice)}</span>
                </div>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={submitting}
                  className="w-full rounded-xl bg-gray-900 hover:bg-black disabled:opacity-60 py-4 text-base font-bold text-white"
                >
                  {submitting ? 'Traitement...' : editing ? 'Mettre à jour' : 'Réserver'}
                </button>
              </aside>
            </div>
          )}
        </section>
      )}
    </div>
  )
}

function Stepper({ step }: { step: number }) {
  return (
    <ol className="flex items-center gap-2" aria-label="Étapes de la réservation">
      {STEP_LABELS.map((label, i) => {
        const n = i + 1
        return (
          <li key={label} className="flex-1 min-w-0">
            <div className={`h-1 rounded-full ${step >= n ? 'bg-nude-700' : 'bg-gray-200'}`} />
            <p className={`mt-1.5 text-[11px] sm:text-xs truncate ${step === n ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
              {n}. {label}
            </p>
          </li>
        )
      })}
    </ol>
  )
}

function StepFooter({
  summary,
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  large,
}: {
  summary?: string
  onBack?: () => void
  onNext: () => void
  nextLabel: string
  nextDisabled?: boolean
  large?: boolean
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      {summary && <p className="flex-1 text-sm text-gray-600">{summary}</p>}
      <div className="flex gap-3">
        {onBack && (
          <Button type="button" variant="outline" onClick={onBack} className="flex-1 sm:flex-none">
            Retour
          </Button>
        )}
        <Button
          type="button"
          onClick={onNext}
          disabled={nextDisabled}
          className={`flex-1 sm:flex-none bg-gradient-to-r from-nude-600 to-warm-600 hover:from-nude-700 hover:to-warm-700 ${large ? 'py-6 text-lg' : ''}`}
        >
          {nextLabel}
        </Button>
      </div>
    </div>
  )
}

function ConfirmedCard({ confirmed, editing, onClose }: { confirmed: Confirmed; editing: boolean; onClose?: () => void }) {
  return (
    <div className="rounded-2xl bg-white border border-gray-200 p-6 sm:p-8 text-center space-y-5">
      <div className="mx-auto w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
        <Check className="w-7 h-7" />
      </div>
      <h2 className="text-2xl font-bold text-gray-900">{editing ? 'Rendez-vous mis à jour' : 'Votre rendez-vous est confirmé'}</h2>
      <div className="text-left rounded-xl bg-gray-50 p-4 space-y-2 text-sm">
        {confirmed.prestations.map((p) => (
          <div key={p.service.id} className="flex justify-between gap-3">
            <span className="font-medium text-gray-900">{p.service.name}</span>
            <span className="text-gray-500">avec {p.staff.first_name}</span>
          </div>
        ))}
        {confirmed.date && confirmed.time && (
          <p className="pt-2 border-t border-gray-200 capitalize text-gray-900">
            {format(confirmed.date, 'EEEE d MMMM yyyy', { locale: fr })} à {confirmed.time}
          </p>
        )}
      </div>
      <p className="text-sm text-gray-600">Le salon a bien reçu votre demande.</p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Link
          href={`/booking/confirmation/${confirmed.appointmentId}`}
          className="inline-flex items-center justify-center rounded-xl bg-gray-900 hover:bg-black px-5 py-3 text-sm font-semibold text-white"
        >
          Voir le détail du rendez-vous
        </Link>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-xl border-2 border-nude-600 px-5 py-3 text-sm font-bold text-nude-700 hover:bg-nude-50"
          >
            Retour au salon
          </button>
        )}
      </div>
    </div>
  )
}
