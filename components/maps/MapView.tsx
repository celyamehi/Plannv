'use client'

// Carte interactive (MapLibre + tuiles OpenFreeMap : gratuit, sans clé API).
// Importer ce composant avec next/dynamic({ ssr: false }) : MapLibre a besoin de `window`.

import { useEffect, useRef } from 'react'
import maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'

export interface MapMarker {
  id: string
  lat: number
  lng: number
  title: string
  subtitle?: string
  href?: string
}

interface MapViewProps {
  /** Salons à afficher (mode liste) */
  markers?: MapMarker[]
  /** Marqueur unique déplaçable (mode sélection d'adresse) */
  pin?: { lat: number; lng: number } | null
  onPinMove?: (lat: number, lng: number) => void
  /** Clic sur la carte (mode sélection d'adresse) */
  onMapClick?: (lat: number, lng: number) => void
  /** Marqueur mis en avant (survol d'une carte de salon) */
  highlightedId?: string | null
  className?: string
}

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
const ALGERIA_CENTER: [number, number] = [4.2, 35.6] // nord de l'Algérie (Alger, Béjaïa, Sétif, Constantine)
const BRAND = '#9a7356'

// Écriture de droite à gauche (arabe) : sans ce module, les lettres s'affichent à l'envers et non liées.
// Chargé une seule fois pour toute l'application (fichier servi depuis /public/vendor).
let rtlPluginRequested = false
function ensureRtlPlugin() {
  if (rtlPluginRequested) return
  rtlPluginRequested = true
  try {
    if (maplibregl.getRTLTextPluginStatus() === 'unavailable') {
      maplibregl.setRTLTextPlugin('/vendor/mapbox-gl-rtl-text.min.js', true)
    }
  } catch (e) {
    console.warn('Module arabe de la carte non chargé :', e)
  }
}

/** Noms de lieux en français quand ils existent (« Alger » plutôt que « Algiers ») */
function preferFrenchLabels(map: maplibregl.Map) {
  const style = map.getStyle()
  for (const layer of style.layers || []) {
    if (layer.type !== 'symbol') continue
    const field = map.getLayoutProperty(layer.id, 'text-field')
    if (!field) continue
    const text = JSON.stringify(field)
    if (!text.includes('name')) continue
    map.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', 'name:fr'], ['get', 'name:latin'], ['get', 'name']])
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

function salonMarkerEl(highlighted: boolean) {
  const el = document.createElement('div')
  el.style.cssText = `width:${highlighted ? 34 : 26}px;height:${highlighted ? 34 : 26}px;border-radius:50%;
    background:${BRAND};border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.35);cursor:pointer;
    transition:width .15s,height .15s;`
  return el
}

export default function MapView({
  markers = [],
  pin = null,
  onPinMove,
  onMapClick,
  highlightedId = null,
  className = '',
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markerRefs = useRef<maplibregl.Marker[]>([])
  const markerEls = useRef<Map<string, HTMLDivElement>>(new Map())
  const pinRef = useRef<maplibregl.Marker | null>(null)
  const clickRef = useRef(onMapClick)
  const moveRef = useRef(onPinMove)
  clickRef.current = onMapClick
  moveRef.current = onPinMove

  // Création de la carte (une seule fois)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return
    ensureRtlPlugin()
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URL,
      center: pin ? [pin.lng, pin.lat] : ALGERIA_CENTER,
      zoom: pin ? 15 : 5.6,
      attributionControl: { compact: true },
    })
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    map.on('click', e => clickRef.current?.(e.lngLat.lat, e.lngLat.lng))
    map.once('load', () => {
      try {
        preferFrenchLabels(map)
      } catch (e) {
        console.warn('Libellés en français non appliqués :', e)
      }
    })
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Marqueurs des salons
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markerRefs.current.forEach(m => m.remove())
    markerRefs.current = []
    markerEls.current.clear()

    const valid = markers.filter(m => Number.isFinite(m.lat) && Number.isFinite(m.lng))
    for (const m of valid) {
      const html =
        `<div style="font-family:inherit;min-width:140px">` +
        `<strong style="font-size:14px">${escapeHtml(m.title)}</strong>` +
        (m.subtitle ? `<div style="font-size:12px;color:#666;margin-top:2px">${escapeHtml(m.subtitle)}</div>` : '') +
        (m.href ? `<a href="${encodeURI(m.href)}" style="display:inline-block;margin-top:6px;font-size:12px;font-weight:600;color:${BRAND}">Voir le salon →</a>` : '') +
        `</div>`
      const el = salonMarkerEl(false)
      markerEls.current.set(m.id, el)
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([m.lng, m.lat])
        .setPopup(new maplibregl.Popup({ offset: 18, closeButton: false }).setHTML(html))
        .addTo(map)
      markerRefs.current.push(marker)
    }

    if (valid.length === 1) {
      map.flyTo({ center: [valid[0].lng, valid[0].lat], zoom: 13 })
    } else if (valid.length > 1) {
      const bounds = new maplibregl.LngLatBounds()
      valid.forEach(m => bounds.extend([m.lng, m.lat]))
      map.fitBounds(bounds, { padding: 50, maxZoom: 14, duration: 600 })
    }
  }, [markers])

  // Mise en avant d'un salon (survol dans la liste) sans recadrer la carte
  useEffect(() => {
    markerEls.current.forEach((el, id) => {
      const size = id === highlightedId ? 34 : 26
      el.style.width = `${size}px`
      el.style.height = `${size}px`
      el.style.zIndex = id === highlightedId ? '10' : ''
    })
  }, [highlightedId, markers])

  // Marqueur déplaçable (sélection d'adresse)
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (!pin) {
      pinRef.current?.remove()
      pinRef.current = null
      return
    }
    if (!pinRef.current) {
      pinRef.current = new maplibregl.Marker({ color: BRAND, draggable: !!moveRef.current })
        .setLngLat([pin.lng, pin.lat])
        .addTo(map)
      pinRef.current.on('dragend', () => {
        const p = pinRef.current!.getLngLat()
        moveRef.current?.(p.lat, p.lng)
      })
    } else {
      pinRef.current.setLngLat([pin.lng, pin.lat])
    }
    map.flyTo({ center: [pin.lng, pin.lat], zoom: Math.max(map.getZoom(), 15) })
  }, [pin])

  return <div ref={containerRef} className={`w-full h-full min-h-[260px] rounded-2xl overflow-hidden ${className}`} />
}
