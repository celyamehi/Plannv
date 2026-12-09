'use client'

// Vitrine d'un salon : photo, infos, prestations par catégorie et barre de réservation en bas.
import { displayAddress } from '@/lib/city'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Instagram,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Share2,
  Star,
  Tag,
  X,
} from 'lucide-react'
import FavoriteButton from '@/components/establishments/FavoriteButton'
import ReviewsList from '@/components/establishments/ReviewsList'
import BookingFlow from '@/components/booking/BookingFlow'
import { isPromoActive, discountPercent, maxDiscount, formatDA } from '@/lib/promo'
import { buildWhatsAppLink } from '@/lib/whatsapp'
import { getDisplayRating } from '@/lib/rating'

interface EstablishmentDetailViewProps {
  establishment: any
  services: any[]
  staff: any[]
  /** false : abonnement du salon terminé, la fiche reste visible sans réservation */
  bookingOpen?: boolean
  /** public : en-tête fixe en haut · client : barre de navigation fixe en bas sur mobile */
  layout?: 'public' | 'client'
}

const DAYS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const WEEK_ORDER = ['samedi', 'dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi']

const CATEGORY_LABELS: Record<string, string> = {
  institut: 'Institut de beauté',
  esthetique: 'Esthétique',
  coiffeur: 'Coiffure',
  manucure: 'Onglerie',
  spa: 'Spa',
  barbier: 'Barbier',
  medecine_esthetique: 'Médecine esthétique',
}

const PROMO_SECTION = '__promos__'
const OTHER_SECTION = '__autres__'

const sectionId = (key: string) => `prestations-${key.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`

const servicePrice = (s: any) => (isPromoActive(s) ? Number(s.promo_price) : Number(s.price) || 0)

function instagramUrl(handle?: string | null) {
  if (!handle) return null
  const h = handle.trim()
  if (/^https?:\/\//i.test(h)) return h
  return `https://instagram.com/${h.replace(/^@/, '')}`
}

export default function EstablishmentDetailView({
  establishment,
  services = [],
  staff = [],
  bookingOpen = true,
  layout = 'public',
}: EstablishmentDetailViewProps) {
  const router = useRouter()
  const [copiedLink, setCopiedLink] = useState(false)
  const [showFullDescription, setShowFullDescription] = useState(false)
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null)
  // Prestations cochées (dans l'ordre de sélection) et parcours de réservation ouvert sur la page
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([])
  const [showBooking, setShowBooking] = useState(false)
  const [activeSection, setActiveSection] = useState<string | null>(null)
  const tabsRef = useRef<HTMLDivElement>(null)

  const galleryImages: string[] = useMemo(() => {
    const list: string[] = []
    if (establishment.cover_image_url) list.push(establishment.cover_image_url)
    if (Array.isArray(establishment.gallery)) {
      establishment.gallery.forEach((img: string) => {
        if (img && !list.includes(img)) list.push(img)
      })
    }
    return list
  }, [establishment])
  const coverImage = galleryImages[0] || null

  // Statut d'ouverture du jour
  const openStatus = useMemo(() => {
    const hours = establishment.opening_hours
    if (!hours || typeof hours !== 'object') return null
    try {
      const now = new Date()
      const today = hours[DAYS_FR[now.getDay()]]
      const nowVal = now.getHours() * 60 + now.getMinutes()
      if (today && !today.closed) {
        const [oh, om] = (today.open || '09:00').split(':').map(Number)
        const [ch, cm] = (today.close || '19:00').split(':').map(Number)
        if (nowVal >= oh * 60 + (om || 0) && nowVal < ch * 60 + (cm || 0)) {
          return { isOpen: true, text: `Ouvert · ferme à ${today.close || '19:00'}` }
        }
        if (nowVal < oh * 60 + (om || 0)) return { isOpen: false, text: `Fermé · ouvre à ${today.open || '09:00'}` }
      }
      for (let i = 1; i <= 7; i++) {
        const name = DAYS_FR[(now.getDay() + i) % 7]
        const s = hours[name]
        if (s && !s.closed && s.open) return { isOpen: false, text: `Fermé · ouvre ${i === 1 ? 'demain' : name} à ${s.open}` }
      }
      return { isOpen: false, text: 'Fermé actuellement' }
    } catch {
      return null
    }
  }, [establishment.opening_hours])

  // Une prestation n'est réservable que si au moins une collaboratrice active la réalise
  const bookableServiceIds = useMemo(() => {
    const ids = new Set<string>()
    staff.forEach((m) => {
      const specs = Array.isArray(m.specialties) ? m.specialties : m.specialties ? [m.specialties] : []
      specs.forEach((id: string) => ids.add(id))
    })
    return ids
  }, [staff])

  // Fiche préinscrite par Kalendo : pas encore de réservation en ligne
  const isUnclaimed = establishment.is_claimed === false
  const canBook = bookingOpen && !isUnclaimed && services.some((s) => bookableServiceIds.has(s.id))
  const isBookable = (s: any) => canBook && bookableServiceIds.has(s.id)
  const serviceNames = new Map(services.map((s) => [s.id, s.name]))
  const salonWhatsApp = buildWhatsAppLink(establishment.phone, `Bonjour, je souhaite prendre rendez-vous chez ${establishment.name}.`)
  const instagram = instagramUrl(establishment.instagram)
  const bestDiscount = useMemo(() => maxDiscount(services), [services])
  const rating = getDisplayRating(establishment.average_rating, establishment.total_reviews)
  const address = displayAddress(establishment) || establishment.city || 'Algérie'
  const mapsUrl =
    establishment.latitude && establishment.longitude
      ? `https://www.google.com/maps?q=${establishment.latitude},${establishment.longitude}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          [establishment.name, establishment.address, establishment.city, 'Algérie'].filter(Boolean).join(' ')
        )}`

  // Prestations regroupées par catégorie (les offres en premier)
  const sections = useMemo(() => {
    const list: { key: string; label: string; items: any[] }[] = []
    const promos = services.filter(isPromoActive)
    if (promos.length > 0) list.push({ key: PROMO_SECTION, label: 'Offres du moment', items: promos })
    const byCat = new Map<string, any[]>()
    services.forEach((s) => {
      const key = s.category?.trim() || OTHER_SECTION
      if (!byCat.has(key)) byCat.set(key, [])
      byCat.get(key)!.push(s)
    })
    byCat.forEach((items, key) => {
      list.push({ key, label: key === OTHER_SECTION ? (byCat.size === 1 ? 'Prestations' : 'Autres prestations') : key, items })
    })
    return list
  }, [services])

  // Onglet actif = section visible à l'écran
  useEffect(() => {
    if (sections.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActiveSection(visible[0].target.getAttribute('data-section'))
      },
      { rootMargin: '-140px 0px -55% 0px' }
    )
    sections.forEach((s) => {
      const el = document.getElementById(sectionId(s.key))
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [sections])

  // Garde l'onglet actif visible dans la barre d'onglets
  useEffect(() => {
    if (!activeSection || !tabsRef.current) return
    const tab = tabsRef.current.querySelector<HTMLElement>(`[data-tab="${activeSection}"]`)
    tab?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [activeSection])

  const scrollToSection = (key: string) => {
    const el = document.getElementById(sectionId(key))
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY - (layout === 'public' ? 150 : 70)
    window.scrollTo({ top, behavior: 'smooth' })
  }

  const selectedServices = selectedServiceIds.map((id) => services.find((s) => s.id === id)).filter(Boolean)
  const selectedTotalPrice = selectedServices.reduce((sum, s) => sum + servicePrice(s), 0)
  const selectedTotalDuration = selectedServices.reduce((sum, s) => sum + (Number(s.duration) || 30), 0)

  const toggleService = (id: string) =>
    setSelectedServiceIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))

  const handleShare = async () => {
    if (typeof window === 'undefined') return
    const url = window.location.href
    try {
      if (navigator.share) {
        await navigator.share({ title: establishment.name, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2500)
    } catch {
      /* partage annulé */
    }
  }

  const description = establishment.description?.trim()
  const categoryLabel = CATEGORY_LABELS[establishment.category] || establishment.category || 'Salon de beauté'

  return (
    <div className="min-h-screen bg-[#faf8f6]">
      {/* ============ PHOTO DU SALON ============ */}
      <section className="relative w-full h-64 sm:h-80 md:h-[380px] bg-nude-200 overflow-hidden">
        {coverImage ? (
          <img src={coverImage} alt={establishment.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-nude-200 via-nude-100 to-warm-200 flex items-center justify-center">
            <span className="text-8xl font-black text-nude-400/70">{establishment.name?.charAt(0)}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/35" />

        <div className="absolute top-4 inset-x-0 px-4 sm:px-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push('/search'))}
            aria-label="Retour"
            className="w-11 h-11 rounded-full bg-white/90 backdrop-blur shadow-md flex items-center justify-center text-gray-900 hover:bg-white"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleShare}
              aria-label="Partager"
              className="w-11 h-11 rounded-full bg-white/90 backdrop-blur shadow-md flex items-center justify-center text-gray-900 hover:bg-white"
            >
              {copiedLink ? <Check className="w-5 h-5 text-emerald-600" /> : <Share2 className="w-5 h-5" />}
            </button>
            <FavoriteButton establishmentId={establishment.id} establishmentName={establishment.name} variant="icon" />
          </div>
        </div>

        <div className="absolute bottom-4 inset-x-0 px-4 sm:px-6 flex items-end justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur px-3.5 py-2 text-sm shadow-md">
            {rating.isNew ? (
              <span className="font-semibold text-gray-900">Nouveau sur Kalendo</span>
            ) : (
              <>
                <Star className="w-4 h-4 fill-nude-600 text-nude-600" />
                <span className="font-bold text-gray-900">{rating.label}</span>
                <span className="text-gray-500">/5 · {rating.count} avis</span>
              </>
            )}
          </span>
          {galleryImages.length > 1 && (
            <button
              type="button"
              onClick={() => setSelectedImageIndex(0)}
              className="inline-flex items-center gap-2 rounded-full bg-black/45 backdrop-blur px-3.5 py-2 text-sm font-semibold text-white border border-white/30 hover:bg-black/60"
            >
              <ImageIcon className="w-4 h-4" />
              Voir les {galleryImages.length} photos
            </button>
          )}
        </div>
      </section>

      {/* ============ INFOS DU SALON ============ */}
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <header className="pt-6 pb-2 space-y-3">
          <h1 translate="no" className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-gray-900 leading-tight">{establishment.name}</h1>
          <p className="text-sm text-gray-500 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span>{categoryLabel}</span>
            <span aria-hidden>·</span>
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-nude-700">
              <MapPin className="w-3.5 h-3.5 text-nude-600" />
              {address}
            </a>
          </p>
          {openStatus && (
            <p className="text-sm flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${openStatus.isOpen ? 'bg-emerald-500' : 'bg-rose-500'}`} />
              <span className={openStatus.isOpen ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>{openStatus.text}</span>
            </p>
          )}
          {description && (
            <div>
              <p className={`text-gray-600 leading-relaxed whitespace-pre-line ${showFullDescription ? '' : 'line-clamp-2'}`}>{description}</p>
              {description.length > 120 && (
                <button type="button" onClick={() => setShowFullDescription((v) => !v)} className="mt-1 text-sm font-semibold text-gray-900 underline underline-offset-2">
                  {showFullDescription ? 'Voir moins' : 'Voir plus'}
                </button>
              )}
            </div>
          )}

          {(instagram || salonWhatsApp || establishment.phone) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {instagram && (
                <a href={instagram} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:border-nude-300">
                  <Instagram className="w-4 h-4 text-nude-600" />
                  Instagram
                </a>
              )}
              {salonWhatsApp ? (
                <a href={salonWhatsApp} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:border-nude-300">
                  <MessageCircle className="w-4 h-4 text-nude-600" />
                  WhatsApp
                </a>
              ) : establishment.phone ? (
                <a href={`tel:${establishment.phone}`} className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-900 hover:border-nude-300">
                  <Phone className="w-4 h-4 text-nude-600" />
                  Appeler
                </a>
              ) : null}
            </div>
          )}

          {canBook && (
            <ul className="flex flex-wrap gap-x-5 gap-y-1.5 pt-1 text-sm text-gray-500">
              {['Réservation 24h/24', 'Réservation en 3 étapes', 'Paiement au salon'].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <Check className="w-4 h-4 text-nude-600" />
                  {t}
                </li>
              ))}
            </ul>
          )}
        </header>

        {isUnclaimed && (
          <div className="mt-4">
            <ClaimBanner establishment={establishment} />
          </div>
        )}

        {bestDiscount > 0 && (
          <button
            type="button"
            onClick={() => scrollToSection(PROMO_SECTION)}
            className="mt-5 w-full text-left rounded-2xl border border-nude-200 bg-white p-4 flex items-center gap-4 hover:border-nude-400"
          >
            <span className="w-12 h-12 rounded-full bg-nude-100 text-nude-700 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-xs font-semibold uppercase tracking-wider text-nude-700">Promotion en cours</span>
              <span className="block text-2xl font-extrabold text-nude-700">-{bestDiscount}%</span>
              <span className="block text-sm text-gray-600">Sur une sélection de prestations</span>
            </span>
            <ChevronRight className="w-5 h-5 text-gray-400 shrink-0" />
          </button>
        )}
      </div>

      {/* ============ ONGLETS DES CATÉGORIES ============ */}
      {sections.length > 0 && (
        <div className={`sticky ${layout === 'public' ? 'top-20' : 'top-0'} z-30 mt-6 bg-[#faf8f6]/95 backdrop-blur border-b border-gray-200`}>
          <div ref={tabsRef} className="max-w-3xl mx-auto px-4 sm:px-6 flex gap-2 overflow-x-auto no-scrollbar py-3" role="tablist" aria-label="Catégories de prestations">
            {sections.map((s) => {
              const active = (activeSection || sections[0].key) === s.key
              return (
                <button
                  key={s.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-tab={s.key}
                  onClick={() => scrollToSection(s.key)}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-medium uppercase tracking-wide transition-colors ${
                    active ? 'bg-white text-gray-900 border border-gray-300 shadow-sm' : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  {s.label}
                  {s.key === PROMO_SECTION && bestDiscount > 0 && (
                    <span className="ml-1.5 rounded-full bg-nude-100 px-1.5 py-0.5 text-[11px] font-bold text-nude-700 normal-case">-{bestDiscount}%</span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pb-8">
        {/* ============ PRESTATIONS ============ */}
        <section className="pt-6">
          <h2 className="flex items-center gap-3 text-xl sm:text-2xl font-bold text-gray-900">
            {canBook && <span className="w-7 h-7 rounded-full bg-gray-900 text-white text-sm flex items-center justify-center">1</span>}
            {canBook ? 'Réservez vos prestations' : 'Prestations'}
          </h2>

          {services.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-500 text-center">
              Les prestations de ce salon seront bientôt affichées.
            </p>
          ) : (
            <div className="mt-2 space-y-8">
              {sections.map((section) => (
                <div key={section.key} id={sectionId(section.key)} data-section={section.key} className="scroll-mt-40">
                  <h3 className="flex items-center gap-3 pt-4 pb-3 text-lg font-bold text-gray-900">
                    <span className="w-1 h-6 rounded-full bg-nude-500" />
                    {section.label}
                    <span className="text-sm font-normal text-gray-400">{section.items.length}</span>
                  </h3>
                  <div className="space-y-3">
                    {section.items.map((service) => (
                      <ServiceCard
                        key={`${section.key}-${service.id}`}
                        service={service}
                        bookable={isBookable(service)}
                        selected={selectedServiceIds.includes(service.id)}
                        onToggle={() => toggleService(service.id)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ============ ÉQUIPE ============ */}
        {staff.length > 0 && (
          <section className="pt-10">
            <h2 className="flex items-center gap-3 pb-4 text-lg font-bold text-gray-900">
              <span className="w-1 h-6 rounded-full bg-nude-500" />
              L&apos;équipe
            </h2>
            <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1">
              {staff.map((member) => (
                <div key={member.id} className="shrink-0 w-24 text-center">
                  <div className="w-20 h-20 mx-auto rounded-full overflow-hidden bg-nude-200 flex items-center justify-center text-nude-800 font-bold text-xl">
                    {member.avatar_url ? (
                      <img src={member.avatar_url} alt={member.first_name} className="w-full h-full object-cover" />
                    ) : (
                      <span>
                        {member.first_name?.charAt(0)}
                        {member.last_name?.charAt(0) || ''}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm font-semibold text-gray-900 truncate">{member.first_name}</p>
                  {Array.isArray(member.specialties) && member.specialties.length > 0 && (
                    <p className="text-xs text-gray-500 line-clamp-2">
                      {member.specialties.map((id: string) => serviceNames.get(id)).filter(Boolean).slice(0, 2).join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ============ INFOS PRATIQUES ============ */}
        <section className="pt-10 grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="flex items-center gap-2 font-bold text-gray-900 mb-3">
              <Clock className="w-4 h-4 text-nude-600" />
              Horaires
            </h2>
            {establishment.opening_hours && typeof establishment.opening_hours === 'object' ? (
              <ul className="space-y-1.5 text-sm">
                {WEEK_ORDER.map((day) => {
                  const s = establishment.opening_hours[day]
                  const isToday = DAYS_FR[new Date().getDay()] === day
                  return (
                    <li key={day} className={`flex justify-between ${isToday ? 'font-bold text-gray-900' : 'text-gray-600'}`}>
                      <span className="capitalize">{day}</span>
                      <span className={s?.closed ? 'text-rose-600' : ''}>{s?.closed ? 'Fermé' : `${s?.open || '09:00'} – ${s?.close || '19:00'}`}</span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">Horaires non renseignés</p>
            )}
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-5 flex flex-col">
            <h2 className="flex items-center gap-2 font-bold text-gray-900 mb-3">
              <MapPin className="w-4 h-4 text-nude-600" />
              Adresse
            </h2>
            <p className="text-sm text-gray-700">
              {[establishment.address, establishment.postal_code, establishment.city].filter(Boolean).join(', ') || 'Adresse disponible sur place'}
            </p>
            {establishment.phone && (
              <a href={`tel:${establishment.phone}`} className="mt-2 text-sm font-semibold text-nude-700 inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                {establishment.phone}
              </a>
            )}
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-auto pt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-gray-900 underline underline-offset-2"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Itinéraire
            </a>
          </div>
        </section>

        {/* ============ AVIS ============ */}
        <section className="pt-10">
          <h2 className="flex items-center gap-3 pb-4 text-lg font-bold text-gray-900">
            <span className="w-1 h-6 rounded-full bg-nude-500" />
            Avis clients
            {establishment.total_reviews > 0 && <span className="text-sm font-normal text-gray-400">{establishment.total_reviews}</span>}
          </h2>
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <ReviewsList establishmentId={establishment.id} />
          </div>
        </section>
      </main>

      {/* ============ BARRE DE RÉSERVATION ============ */}
      {canBook && (
        <div className={`sticky z-40 ${layout === 'client' ? 'bottom-16 lg:bottom-0' : 'bottom-0 pb-[env(safe-area-inset-bottom)]'}`}>
          <div className="max-w-3xl mx-auto px-3 sm:px-6 pb-3">
            <div className="rounded-2xl bg-white border border-gray-200 shadow-[0_-4px_24px_rgba(84,62,49,0.12)] p-4 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className={`h-1 w-6 rounded-full ${i === 0 ? 'bg-nude-600' : 'bg-gray-200'}`} />
                  ))}
                  <span className="ml-2 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-gray-500">Étape 1 sur 4</span>
                </div>
                {selectedServices.length > 0 ? (
                  <>
                    <p className="mt-1.5 text-sm text-gray-600 truncate">
                      {selectedServices.length === 1 ? selectedServices[0].name : `${selectedServices.length} prestations`}
                    </p>
                    <p className="text-lg font-extrabold text-gray-900 leading-tight">
                      {formatDA(selectedTotalPrice)}
                      <span className="text-sm font-normal text-gray-500"> · {selectedTotalDuration} min</span>
                    </p>
                  </>
                ) : (
                  <p className="mt-1.5 text-base font-bold text-gray-900">Choisissez une prestation</p>
                )}
              </div>
              {selectedServices.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowBooking(true)}
                  className="shrink-0 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-nude-600 to-warm-600 hover:from-nude-700 hover:to-warm-700 px-5 py-3.5 text-sm font-bold text-white shadow-md active:scale-95"
                >
                  Réserver
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => sections[0] && scrollToSection(sections[0].key)}
                  className="shrink-0 rounded-xl border-2 border-nude-600 px-4 py-3 text-sm font-bold text-nude-700 hover:bg-nude-50"
                >
                  Voir les prestations
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============ PARCOURS DE RÉSERVATION (sur la page du salon, sans changer d'adresse) ============ */}
      {showBooking && canBook && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-[#faf8f6]" role="dialog" aria-modal="true" aria-label={`Réserver chez ${establishment.name}`}>
          <div className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-gray-200">
            <div className="max-w-3xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowBooking(false)}
                className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700 hover:text-gray-900"
              >
                <ArrowLeft className="w-4 h-4" />
                Retour au salon
              </button>
              <p translate="no" className="font-semibold text-gray-900 truncate">{establishment.name}</p>
            </div>
          </div>
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 pb-16">
            <BookingFlow
              establishment={establishment}
              services={services}
              staff={staff}
              initialServiceIds={selectedServiceIds}
              onComplete={() => setSelectedServiceIds([])}
              onClose={() => setShowBooking(false)}
            />
          </div>
        </div>
      )}

      {/* ============ GALERIE PLEIN ÉCRAN ============ */}
      {selectedImageIndex !== null && galleryImages[selectedImageIndex] && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4" role="dialog" aria-label="Photos du salon">
          <button type="button" onClick={() => setSelectedImageIndex(null)} aria-label="Fermer" className="absolute top-4 right-4 text-white/80 hover:text-white p-2 rounded-full bg-white/10 hover:bg-white/20 z-10">
            <X className="w-6 h-6" />
          </button>
          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Photo précédente"
                onClick={() => setSelectedImageIndex((p) => (p === null || p === 0 ? galleryImages.length - 1 : p - 1))}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-2.5 rounded-full bg-white/10 hover:bg-white/20 z-10"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="Photo suivante"
                onClick={() => setSelectedImageIndex((p) => (p === null || p === galleryImages.length - 1 ? 0 : p + 1))}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-2.5 rounded-full bg-white/10 hover:bg-white/20 z-10"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
          <div className="max-w-4xl max-h-[85vh] flex flex-col items-center">
            <img src={galleryImages[selectedImageIndex]} alt={`Photo ${selectedImageIndex + 1}`} className="max-h-[80vh] max-w-full rounded-2xl object-contain shadow-2xl" />
            <p className="text-white/70 text-xs mt-3">
              Photo {selectedImageIndex + 1} sur {galleryImages.length}
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

/** Carte d'une prestation : le bouton + la sélectionne pour la réservation */
function ServiceCard({ service, bookable, selected, onToggle }: { service: any; bookable: boolean; selected: boolean; onToggle: () => void }) {
  const promo = isPromoActive(service)
  const price = Number(service.price) || 0
  const content = (
    <>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-gray-900 text-base flex items-center gap-2 flex-wrap">
          {service.name}
          {promo && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-nude-600 text-white">-{discountPercent(service)}%</span>}
        </p>
        {service.description && <p className="mt-1 text-sm text-gray-500 line-clamp-2">{service.description}</p>}
        <p className="mt-1.5 text-sm text-gray-500">
          {promo ? (
            <>
              <span className="line-through text-gray-400 mr-1.5">{formatDA(price)}</span>
              <span className="font-bold text-nude-700">{formatDA(Number(service.promo_price))}</span>
            </>
          ) : price > 0 ? (
            <span className="font-bold text-nude-700">{formatDA(price)}</span>
          ) : (
            <span className="font-semibold text-gray-700">Sur devis</span>
          )}
          <span> · {service.duration || 30} min</span>
        </p>
      </div>
      {bookable && (
        <span
          aria-hidden
          className={`shrink-0 w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
            selected ? 'bg-nude-600 text-white' : 'border border-gray-300 text-gray-900'
          }`}
        >
          {selected ? <Check className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
        </span>
      )}
    </>
  )

  const base = 'w-full text-left rounded-2xl bg-white p-4 sm:p-5 flex items-center gap-4 transition-all'
  if (!bookable) return <div className={`${base} border border-gray-200`}>{content}</div>
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      aria-label={`${selected ? 'Retirer' : 'Choisir'} ${service.name}`}
      className={`${base} ${selected ? 'border-2 border-gray-900 shadow-sm' : 'border border-gray-200 hover:border-nude-300'}`}
    >
      {content}
    </button>
  )
}

/** Encart affiché sur une fiche préinscrite par Kalendo, pas encore récupérée par sa gérante */
function ClaimBanner({ establishment }: { establishment: any }) {
  return (
    <div className="rounded-2xl border-l-4 border-nude-500 bg-nude-50 p-5">
      <p className="font-bold text-gray-900">Vous êtes la gérante de ce salon ?</p>
      <p className="text-sm text-gray-600 mt-1">
        Votre salon est déjà prêt sur Kalendo. Créez votre compte en 2 minutes : après une vérification rapide, il est activé pour recevoir des réservations en ligne
        24h/24.
      </p>
      <Link
        href={`/revendiquer/${establishment.slug}`}
        className="mt-3 inline-flex items-center justify-center bg-gray-900 hover:bg-black text-white text-sm font-semibold px-4 py-2.5 rounded-xl"
      >
        Continuer l&apos;inscription
      </Link>
    </div>
  )
}
