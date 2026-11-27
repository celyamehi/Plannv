'use client'

// Lien de réservation du salon : copier, partager sur WhatsApp, QR code à imprimer.
import { useState } from 'react'
import QRCode from 'qrcode'
import { Link2, Copy, Check, QrCode, Download, X, MessageCircle, ExternalLink } from 'lucide-react'

const SITE_URL = 'https://www.kalendo.space'

export default function BookingLinkCard({ slug, name }: { slug: string; name: string }) {
  const url = `${SITE_URL}/establishments/${slug}`
  const display = url.replace(/^https:\/\/www\./, '')
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState<string | null>(null)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copiez votre lien :', url)
    }
  }

  const share = `https://wa.me/?text=${encodeURIComponent(`Réservez chez ${name} en ligne, 24h/24 : ${url}`)}`

  const openQr = async () => {
    setQr(await QRCode.toDataURL(url, { width: 640, margin: 2, color: { dark: '#3d2b1f', light: '#ffffff' } }))
  }

  return (
    <>
      <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-nude-100 flex items-center justify-center shrink-0">
            <Link2 className="w-5 h-5 text-nude-700" />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-gray-500">Votre lien de réservation · à mettre dans votre bio Instagram</p>
            <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-gray-900 hover:text-nude-700 truncate inline-flex items-center gap-1 max-w-full">
              <span className="truncate">{display}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </a>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={copy} className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50">
            {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Copié' : 'Copier'}
          </button>
          <a href={share} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-green-200 text-green-700 hover:bg-green-50">
            <MessageCircle className="w-4 h-4" />
            Partager
          </a>
          <button onClick={openQr} className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50">
            <QrCode className="w-4 h-4" />
            QR code
          </button>
        </div>
      </div>

      {qr && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setQr(null)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm text-center" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-bold text-gray-900">QR code de {name}</h3>
              <button onClick={() => setQr(null)} aria-label="Fermer" className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-4">Imprimez-le et posez-le à l&apos;accueil : vos clientes le scannent pour réserver.</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`QR code de réservation ${name}`} className="w-full rounded-lg border border-gray-100" />
            <p className="text-xs text-gray-500 mt-2">{display}</p>
            <a
              href={qr}
              download={`qr-reservation-${slug}.png`}
              className="mt-4 inline-flex items-center justify-center gap-2 w-full bg-nude-700 hover:bg-nude-800 text-white font-semibold text-sm px-4 py-2.5 rounded-xl"
            >
              <Download className="w-4 h-4" />
              Télécharger le QR code
            </a>
          </div>
        </div>
      )}
    </>
  )
}
