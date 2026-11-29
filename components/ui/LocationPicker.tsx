'use client'

import { useState, useEffect, useMemo, useRef } from 'react'
import dynamic from 'next/dynamic'
import { Navigation, MapPin, Loader2, CheckCircle2, ExternalLink, RotateCcw, Search } from 'lucide-react'
import algerianCities from '@/data/algerian-cities.json'
import { searchAddress, reverseGeocode, type GeoResult } from '@/lib/geocode'
import { looksLikeStreet } from '@/lib/location-validation'

const MapView = dynamic(() => import('@/components/maps/MapView'), {
  ssr: false,
  loading: () => <div className="w-full h-full min-h-[260px] rounded-2xl bg-gray-100 animate-pulse" />,
})

export interface LocationData {
  address: string
  city: string
  postalCode: string
  latitude: number | null
  longitude: number | null
  wilaya?: string
}

interface LocationPickerProps {
  onLocationSelect: (location: LocationData) => void
  initialLocation?: {
    address?: string
    city?: string
    postalCode?: string
    latitude?: number | null
    longitude?: number | null
    wilaya?: string
  }
  className?: string
  showDirectFields?: boolean
}

export default function LocationPicker({
  onLocationSelect,
  initialLocation,
  className = '',
}: LocationPickerProps) {
  // Trouver la wilaya initiale
  const findInitialWilaya = () => {
    if (initialLocation?.wilaya) return initialLocation.wilaya
    if (initialLocation?.city) {
      const match = algerianCities.find(w => 
        w.wilaya.toLowerCase() === initialLocation.city?.toLowerCase() ||
        w.communes.some(c => c.toLowerCase() === initialLocation.city?.toLowerCase())
      )
      if (match) return match.wilaya
    }
    return 'Alger'
  }

  const [wilaya, setWilaya] = useState<string>(findInitialWilaya())
  const [city, setCity] = useState<string>(initialLocation?.city || 'Alger Centre')
  const [address, setAddress] = useState<string>(initialLocation?.address || '')
  const [postalCode, setPostalCode] = useState<string>(initialLocation?.postalCode || '')
  const [latitude, setLatitude] = useState<number | null>(initialLocation?.latitude || null)
  const [longitude, setLongitude] = useState<number | null>(initialLocation?.longitude || null)
  
  const [isCustomCity, setIsCustomCity] = useState<boolean>(false)
  const [gettingGps, setGettingGps] = useState<boolean>(false)
  const [gpsSuccess, setGpsSuccess] = useState<string | null>(null)
  const [gpsError, setGpsError] = useState<string | null>(null)

  // Recherche d'adresse (autocomplétion)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<GeoResult[]>([])
  const [searching, setSearching] = useState(false)
  const [showResults, setShowResults] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (query.trim().length < 3) {
      setResults([])
      return
    }
    const t = setTimeout(async () => {
      abortRef.current?.abort()
      const ctrl = new AbortController()
      abortRef.current = ctrl
      setSearching(true)
      try {
        setResults(await searchAddress(query, ctrl.signal))
        setShowResults(true)
      } catch (e: any) {
        if (e?.name !== 'AbortError') setResults([])
      } finally {
        setSearching(false)
      }
    }, 350)
    return () => clearTimeout(t)
  }, [query])

  // Applique un lieu trouvé (recherche, clic sur la carte, GPS) à tous les champs
  const applyPlace = (place: Omit<GeoResult, 'label'>) => {
    const newWilaya = place.wilaya || wilaya
    const wilayaObj = algerianCities.find(w => w.wilaya === newWilaya)
    const inList = !!wilayaObj?.communes.includes(place.city)
    const newCity = place.city || city
    setWilaya(newWilaya)
    setCity(newCity)
    setIsCustomCity(!!place.city && !inList)
    if (place.address) setAddress(place.address)
    if (place.postalCode) setPostalCode(place.postalCode)
    setLatitude(place.latitude)
    setLongitude(place.longitude)
    onLocationSelect({
      address: place.address || address,
      city: newCity,
      postalCode: place.postalCode || postalCode,
      latitude: place.latitude,
      longitude: place.longitude,
      wilaya: newWilaya,
    })
  }

  const handleSelectResult = (r: GeoResult) => {
    applyPlace(r)
    setQuery(r.label)
    setShowResults(false)
  }

  // Clic sur la carte ou déplacement de l'épingle : on met à jour la position puis l'adresse
  const handlePinMove = async (lat: number, lng: number) => {
    setLatitude(lat)
    setLongitude(lng)
    notifyParent({ latitude: lat, longitude: lng })
    try {
      const place = await reverseGeocode(lat, lng)
      if (place) applyPlace(place)
    } catch {
      /* l'adresse reste modifiable à la main */
    }
  }

  const pin = useMemo(
    () => (latitude && longitude ? { lat: Number(latitude), lng: Number(longitude) } : null),
    [latitude, longitude]
  )

  // Liste des communes de la wilaya actuelle
  const currentWilayaData = algerianCities.find(w => w.wilaya.toLowerCase() === wilaya.toLowerCase())
  const availableCommunes = currentWilayaData ? currentWilayaData.communes : []

  // Synchronisation avec initialLocation si mis à jour
  useEffect(() => {
    if (initialLocation) {
      if (initialLocation.address !== undefined) setAddress(initialLocation.address)
      if (initialLocation.city !== undefined) setCity(initialLocation.city)
      if (initialLocation.postalCode !== undefined) setPostalCode(initialLocation.postalCode)
      if (initialLocation.latitude !== undefined) setLatitude(initialLocation.latitude)
      if (initialLocation.longitude !== undefined) setLongitude(initialLocation.longitude)
      if (initialLocation.wilaya) {
        setWilaya(initialLocation.wilaya)
      }
    }
  }, [initialLocation])

  // Notifier le parent des changements
  const notifyParent = (updates: Partial<LocationData>) => {
    const updated: LocationData = {
      address: updates.address !== undefined ? updates.address : address,
      city: updates.city !== undefined ? updates.city : city,
      postalCode: updates.postalCode !== undefined ? updates.postalCode : postalCode,
      latitude: updates.latitude !== undefined ? updates.latitude : latitude,
      longitude: updates.longitude !== undefined ? updates.longitude : longitude,
      wilaya: updates.wilaya !== undefined ? updates.wilaya : wilaya,
    }
    onLocationSelect(updated)
  }

  // Changement de Wilaya
  const handleWilayaChange = (newWilaya: string) => {
    setWilaya(newWilaya)
    const wilayaObj = algerianCities.find(w => w.wilaya.toLowerCase() === newWilaya.toLowerCase())
    const defaultCommune = wilayaObj && wilayaObj.communes.length > 0 ? wilayaObj.communes[0] : newWilaya
    setCity(defaultCommune)
    setIsCustomCity(false)
    notifyParent({ wilaya: newWilaya, city: defaultCommune })
  }

  // Changement de Commune
  const handleCommuneChange = (val: string) => {
    if (val === '__custom__') {
      setIsCustomCity(true)
      return
    }
    setCity(val)
    notifyParent({ city: val })
  }

  // Géolocalisation GPS (parfaitement fonctionnelle et directe)
  const handleGetGps = async () => {
    if (!navigator.geolocation) {
      setGpsError('La géolocalisation n\'est pas supportée par votre navigateur.')
      return
    }

    setGettingGps(true)
    setGpsError(null)
    setGpsSuccess(null)

    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 0
        })
      })

      const lat = position.coords.latitude
      const lng = position.coords.longitude
      setLatitude(lat)
      setLongitude(lng)

      const place = await reverseGeocode(lat, lng).catch(() => null)
      applyPlace(place ?? { address: address || 'Position GPS', city, wilaya, postalCode, latitude: lat, longitude: lng })
      const detectedCity = place?.city || city
      const detectedWilaya = place?.wilaya || wilaya

      setGpsSuccess(`Position GPS enregistrée avec succès ! (${detectedCity}, ${detectedWilaya})`)
      setTimeout(() => setGpsSuccess(null), 5000)

    } catch (err: any) {
      if (err.code === 1) {
        setGpsError('Veuillez autoriser l\'accès à la localisation dans votre navigateur.')
      } else if (err.code === 3) {
        setGpsError('Délai d\'attente GPS dépassé. Veuillez réessayer ou remplir manuellement.')
      } else {
        setGpsError('Impossible d\'obtenir votre position GPS. Veuillez renseigner l\'adresse ci-dessous.')
      }
    } finally {
      setGettingGps(false)
    }
  }

  const googleMapsUrl = latitude && longitude
    ? `https://www.google.com/maps?q=${latitude},${longitude}`
    : null

  return (
    <div className={`space-y-3.5 bg-gray-50/70 p-4 rounded-2xl border border-gray-200/90 shadow-2xs ${className}`}>
      
      {/* 0. Recherche d'adresse avec suggestions */}
      <div className="relative">
        <label htmlFor="address-search" className="text-xs font-semibold text-gray-700">
          Rechercher l&apos;adresse du salon
        </label>
        <div className="relative mt-1 flex items-center">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
          <input
            id="address-search"
            type="text"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => results.length > 0 && setShowResults(true)}
            onBlur={() => setTimeout(() => setShowResults(false), 200)}
            placeholder="Ex : Cité 1000 logements Sétif, Rue Didouche Mourad Alger…"
            className="w-full pl-9 pr-9 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-nude-600 focus:border-transparent transition-all"
          />
          {searching && <Loader2 className="w-4 h-4 text-gray-400 animate-spin absolute right-3" />}
        </div>
        {showResults && query.trim().length >= 3 && !searching && (
          <ul className="absolute z-30 mt-1 w-full max-h-72 overflow-auto bg-white border border-gray-200 rounded-xl shadow-lg">
            {results.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-gray-500">
                Aucun résultat. Essayez le nom du quartier ou de la commune, ou placez l&apos;épingle sur la carte.
              </li>
            ) : (
              results.map((r, i) => (
                <li key={`${r.latitude}-${r.longitude}-${i}`}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => handleSelectResult(r)}
                    className="w-full text-left px-3 py-2.5 text-sm hover:bg-nude-50 flex items-start gap-2"
                  >
                    <MapPin className="w-4 h-4 text-nude-600 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-800">{r.label}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      {/* 1. Bouton GPS Principal - Simple & Instantané */}
      <div>
        <button
          type="button"
          onClick={handleGetGps}
          disabled={gettingGps}
          className="w-full flex items-center justify-center gap-2.5 px-4 py-3 bg-gradient-to-r from-nude-700 via-nude-600 to-warm-600 text-white font-semibold text-sm rounded-xl shadow-xs hover:shadow-md hover:from-nude-800 hover:to-warm-700 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {gettingGps ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Détection de votre position GPS en cours...</span>
            </>
          ) : (
            <>
              <Navigation className="w-4 h-4 text-white fill-white/20" />
              <span>Remplir automatiquement avec ma position GPS</span>
            </>
          )}
        </button>

        {/* Message de succès GPS */}
        {gpsSuccess && (
          <div className="mt-2.5 flex items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-medium animate-in fade-in duration-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{gpsSuccess}</span>
          </div>
        )}

        {/* Message d'erreur GPS */}
        {gpsError && (
          <div className="mt-2.5 p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs">
            {gpsError}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 my-1">
        <div className="flex-1 h-px bg-gray-200"></div>
        <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
          Ou renseignez ci-dessous
        </span>
        <div className="flex-1 h-px bg-gray-200"></div>
      </div>

      {/* 2. Champs de localisation directs : Wilaya & Commune */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Wilaya (58 Wilayas d'Algérie) */}
        <div className="space-y-1">
          <label htmlFor="wilaya-select" className="text-xs font-semibold text-gray-700">
            Wilaya *
          </label>
          <select
            id="wilaya-select"
            value={wilaya}
            onChange={(e) => handleWilayaChange(e.target.value)}
            className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-nude-600 focus:border-transparent transition-all"
          >
            {algerianCities.map((item, index) => {
              const wilayaNumber = String(index + 1).padStart(2, '0')
              return (
                <option key={item.wilaya} value={item.wilaya}>
                  {wilayaNumber} - {item.wilaya}
                </option>
              )
            })}
          </select>
        </div>

        {/* Commune / Ville */}
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="commune-select" className="text-xs font-semibold text-gray-700">
              Commune / Ville *
            </label>
            {isCustomCity && (
              <button
                type="button"
                onClick={() => setIsCustomCity(false)}
                className="text-[11px] text-nude-600 hover:text-nude-700 flex items-center gap-1 font-medium"
              >
                <RotateCcw className="w-3 h-3" /> Liste des communes
              </button>
            )}
          </div>

          {!isCustomCity ? (
            <select
              id="commune-select"
              value={city}
              onChange={(e) => handleCommuneChange(e.target.value)}
              className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-nude-600 focus:border-transparent transition-all"
            >
              {availableCommunes.map((com) => (
                <option key={com} value={com}>
                  {com}
                </option>
              ))}
              <option value="__custom__">➕ Autre commune (saisie libre)...</option>
            </select>
          ) : (
            <input
              type="text"
              id="commune-input"
              value={city}
              onChange={(e) => {
                setCity(e.target.value)
                notifyParent({ city: e.target.value })
              }}
              placeholder="Nom de la commune (ex : Tazoult)"
              className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-nude-600 focus:border-transparent transition-all"
              required
            />
          )}
          {isCustomCity && city.trim() && looksLikeStreet(city) && (
            <p className="text-[11px] text-red-600">
              Ceci ressemble à une rue. Mettez la rue dans « Adresse précise » et seulement le nom de la commune ici.
            </p>
          )}
        </div>
      </div>

      {/* 3. Adresse précise (Rue, Quartier) */}
      <div className="space-y-1">
        <label htmlFor="address-precise" className="text-xs font-semibold text-gray-700">
          Adresse précise (Rue, quartier, n° de porte, bâtiment) *
        </label>
        <div className="relative flex items-center">
          <MapPin className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
          <input
            id="address-precise"
            type="text"
            value={address}
            onChange={(e) => {
              setAddress(e.target.value)
              notifyParent({ address: e.target.value })
            }}
            placeholder="Ex : 12 Rue Didouche Mourad, Centre-ville"
            className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-nude-600 focus:border-transparent transition-all"
            required
          />
        </div>
      </div>

      {/* Carte : cliquez ou déplacez l'épingle pour placer le salon au bon endroit */}
      <div className="space-y-1">
        <p className="text-xs font-semibold text-gray-700">
          Position sur la carte{' '}
          <span className="font-normal text-gray-500">— cliquez sur la carte ou déplacez l&apos;épingle</span>
        </p>
        <div className="h-64 sm:h-72">
          <MapView pin={pin} onPinMove={handlePinMove} onMapClick={handlePinMove} />
        </div>
      </div>

      {!(latitude && longitude) && (
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Le salon n&apos;est pas encore placé sur la carte : cherchez l&apos;adresse, utilisez le GPS ou cliquez sur la carte.
        </p>
      )}

      {/* 4. Code Postal (Optionnel) & Badge GPS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="w-full sm:w-44 space-y-1">
          <label htmlFor="postal-code" className="text-xs font-medium text-gray-600">
            Code postal (optionnel)
          </label>
          <input
            id="postal-code"
            type="text"
            value={postalCode}
            onChange={(e) => {
              setPostalCode(e.target.value)
              notifyParent({ postalCode: e.target.value })
            }}
            placeholder="Ex : 16000"
            className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-800 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-nude-600 transition-all"
          />
        </div>

        {/* Badge Coordonnées GPS avec lien de vérification Google Maps */}
        {latitude && longitude ? (
          <div className="flex items-center gap-2 self-end sm:self-center bg-white px-3 py-1.5 rounded-xl border border-gray-200 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span className="text-[11px] text-gray-600 font-mono">
              GPS : {Number(latitude).toFixed(4)}, {Number(longitude).toFixed(4)}
            </span>
            {googleMapsUrl && (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-semibold text-nude-600 hover:text-nude-800 inline-flex items-center gap-0.5 ml-1"
                title="Vérifier sur Google Maps"
              >
                <span>Voir sur Maps</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-gray-400 self-end sm:self-center">
            💡 Astuce : Cliquez sur le bouton GPS pour géolocaliser votre salon au mètre près.
          </p>
        )}
      </div>

    </div>
  )
}
