'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowLeft, ArrowRight, HelpCircle, X } from 'lucide-react'
import { GUIDE_TOURS, type GuideStep, type GuideTourId } from '@/lib/guide-tours'

interface GuideTourProps {
  tour: GuideTourId
  /** Remonte le bouton « Guide » au-dessus d'une barre de navigation en bas d'écran (mobile) */
  aboveBottomNav?: boolean
  /** Masque le bouton « Guide » (le guide se lance quand même la première fois) */
  hideButton?: boolean
}

const STORAGE_PREFIX = 'kalendo-guide:'
const GAP = 14
const MARGIN = 12

function readSeen(tour: string) {
  try {
    return localStorage.getItem(STORAGE_PREFIX + tour) === 'vu'
  } catch {
    return true // stockage bloqué : on ne relance pas le guide à chaque visite
  }
}

function markSeen(tour: string) {
  try {
    localStorage.setItem(STORAGE_PREFIX + tour, 'vu')
  } catch {
    /* rien */
  }
}

function isVisible(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return false
  const style = getComputedStyle(el)
  return style.visibility !== 'hidden' && style.display !== 'none'
}

/** Premier élément visible parmi les cibles de l'étape ; alt = on a pris une cible de secours (ex. menu mobile) */
function findTarget(step: GuideStep): { el: HTMLElement | null; alt: boolean } {
  const selectors = step.target ? (Array.isArray(step.target) ? step.target : [step.target]) : []
  for (let i = 0; i < selectors.length; i++) {
    const nodes = document.querySelectorAll<HTMLElement>(selectors[i])
    for (const el of Array.from(nodes)) {
      if (isVisible(el)) return { el, alt: i > 0 }
    }
  }
  return { el: null, alt: false }
}

export default function GuideTour({ tour, aboveBottomNav = false, hideButton = false }: GuideTourProps) {
  const steps = GUIDE_TOURS[tour]
  const [mounted, setMounted] = useState(false)
  const [index, setIndex] = useState<number | null>(null)
  const [target, setTarget] = useState<{ el: HTMLElement | null; alt: boolean }>({ el: null, alt: false })
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [bubbleH, setBubbleH] = useState(180)
  const [viewport, setViewport] = useState({ w: 0, h: 0 })
  const bubbleRef = useRef<HTMLDivElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  useEffect(() => setMounted(true), [])

  // Cherche l'étape suivante (ou précédente) dont la cible existe à l'écran
  const goTo = useCallback(
    (start: number, dir: 1 | -1) => {
      for (let i = start; i >= 0 && i < steps.length; i += dir) {
        const step = steps[i]
        if (!step.target) {
          setTarget({ el: null, alt: false })
          setIndex(i)
          return
        }
        const found = findTarget(step)
        if (found.el) {
          setTarget(found)
          setIndex(i)
          return
        }
      }
      // Plus d'étape possible dans ce sens
      if (dir === 1) {
        markSeen(tour)
        setIndex(null)
      }
    },
    [steps, tour]
  )

  const start = useCallback(() => goTo(0, 1), [goTo])

  const close = useCallback(() => {
    markSeen(tour)
    setIndex(null)
  }, [tour])

  // Premier passage : on attend que la page ait affiché ses éléments, puis on lance le guide
  useEffect(() => {
    if (readSeen(tour)) return
    let tries = 0
    const firstTarget = steps.find((s) => s.target)
    const timer = window.setInterval(() => {
      tries++
      const ready = !firstTarget || findTarget(firstTarget).el
      if (ready || tries > 15) {
        window.clearInterval(timer)
        if (ready) start()
      }
    }, 300)
    return () => window.clearInterval(timer)
  }, [tour, steps, start])

  // Amène la cible à l'écran puis suit ses déplacements (défilement, redimensionnement)
  useEffect(() => {
    if (index === null) return
    const el = target.el
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        setViewport({ w: window.innerWidth, h: window.innerHeight })
        setRect(el && el.isConnected ? el.getBoundingClientRect() : null)
      })
    }
    if (el) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    measure()
    const settle = window.setTimeout(measure, 400)
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(settle)
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [index, target])

  useLayoutEffect(() => {
    if (bubbleRef.current) setBubbleH(bubbleRef.current.offsetHeight)
  }, [index, rect, viewport.w])

  useEffect(() => {
    if (index === null) return
    nextRef.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') goTo(index + 1, 1)
      if (e.key === 'ArrowLeft' && index > 0) goTo(index - 1, -1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, close, goTo])

  const helpButton = !hideButton && index === null && (
    <button
      type="button"
      onClick={start}
      aria-label="Lancer le guide d'utilisation"
      className={`fixed right-4 z-[60] inline-flex items-center gap-1.5 rounded-full bg-white/95 backdrop-blur border border-nude-200 shadow-lg px-3.5 py-2 text-sm font-semibold text-nude-800 hover:bg-nude-50 ${
        aboveBottomNav ? 'bottom-24 lg:bottom-6' : 'bottom-6'
      }`}
      style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      <HelpCircle className="w-4 h-4" />
      Guide
    </button>
  )

  if (!mounted) return null
  if (index === null) return helpButton ? createPortal(helpButton, document.body) : null

  const step = steps[index]
  const text = target.alt && step.textAlt ? step.textAlt : step.text
  const total = steps.length
  const isLast = !steps.slice(index + 1).some((s) => !s.target || findTarget(s).el)

  // Position de la bulle : sous la cible s'il y a la place, sinon au-dessus ; centrée si pas de cible
  const vw = viewport.w || window.innerWidth
  const vh = viewport.h || window.innerHeight
  const width = Math.min(340, vw - MARGIN * 2)
  let bubbleStyle: React.CSSProperties
  let arrow: { side: 'top' | 'bottom'; left: number } | null = null

  if (rect) {
    const center = rect.left + rect.width / 2
    const left = Math.min(Math.max(center - width / 2, MARGIN), vw - width - MARGIN)
    const spaceBelow = vh - rect.bottom
    const spaceAbove = rect.top
    let top: number
    if (spaceBelow >= bubbleH + GAP + MARGIN || spaceBelow >= spaceAbove) {
      top = Math.min(rect.bottom + GAP, vh - bubbleH - MARGIN)
      arrow = { side: 'top', left: Math.min(Math.max(center - left, 22), width - 22) }
    } else {
      top = Math.max(rect.top - GAP - bubbleH, MARGIN)
      arrow = { side: 'bottom', left: Math.min(Math.max(center - left, 22), width - 22) }
    }
    // La flèche n'a de sens que si la bulle touche bien la cible
    if (top + bubbleH < rect.top - GAP - 4 || top > rect.bottom + GAP + 4) arrow = null
    bubbleStyle = { top, left, width }
  } else {
    bubbleStyle = { top: Math.max((vh - bubbleH) / 2, MARGIN), left: (vw - width) / 2, width }
  }

  const pad = 6

  return createPortal(
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-labelledby="guide-title">
      {/* Fond assombri ; la zone de la cible reste éclairée */}
      {rect ? (
        <div
          className="fixed rounded-xl pointer-events-none transition-all duration-300 ease-out"
          style={{
            top: rect.top - pad,
            left: rect.left - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(28, 20, 16, 0.58)',
          }}
        >
          <span className="absolute inset-0 rounded-xl ring-2 ring-nude-400 animate-pulse" />
        </div>
      ) : (
        <div className="fixed inset-0 bg-[rgba(28,20,16,0.58)]" />
      )}

      {/* Bloque les clics sur la page pendant le guide */}
      <div className="fixed inset-0" onClick={(e) => e.stopPropagation()} />

      <div
        ref={bubbleRef}
        className="fixed bg-white rounded-2xl shadow-2xl p-5 transition-[top,left] duration-300 ease-out"
        style={bubbleStyle}
      >
        {arrow && (
          <span
            aria-hidden
            className="absolute w-4 h-4 bg-white rotate-45"
            style={{
              left: arrow.left - 8,
              ...(arrow.side === 'top' ? { top: -7 } : { bottom: -7 }),
            }}
          />
        )}

        <div className="relative flex items-start justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-nude-600">
            Guide · {index + 1}/{total}
          </p>
          <button
            type="button"
            onClick={close}
            aria-label="Fermer le guide"
            className="-mt-1 -mr-1 p-1 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h2 id="guide-title" className="relative mt-1 text-base font-bold text-gray-900 text-balance">
          {step.title}
        </h2>
        <p className="relative mt-1.5 text-sm leading-relaxed text-gray-600">{text}</p>

        <div className="relative mt-4 flex items-center justify-between gap-2">
          <button type="button" onClick={close} className="text-sm font-medium text-gray-500 hover:text-gray-800">
            Passer
          </button>
          <div className="flex items-center gap-2">
            {index > 0 && (
              <button
                type="button"
                onClick={() => goTo(index - 1, -1)}
                aria-label="Étape précédente"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={() => (isLast ? close() : goTo(index + 1, 1))}
              className="h-9 px-4 inline-flex items-center gap-1.5 rounded-lg bg-nude-700 hover:bg-nude-800 text-white text-sm font-semibold"
            >
              {isLast ? "C'est compris" : 'Suivant'}
              {!isLast && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
