'use client'

// Cloche de notifications : nouvelles réservations (salon) et rappels de rendez-vous (cliente).
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Bell } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'

type Notif = {
  id: string
  kind: 'new_booking' | 'reminder'
  title: string
  body: string | null
  link: string | null
  read_at: string | null
  created_at: string
}

// Un seul contexte audio, créé au premier clic sur la page : les navigateurs bloquent le son sinon.
let audioCtx: AudioContext | null = null

function getAudioCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext
      if (!Ctx) return null
      audioCtx = new Ctx()
    }
    return audioCtx
  } catch {
    return null
  }
}

/** Petit carillon synthétisé (pas de fichier audio). Sans clic préalable sur la page, le son reste muet. */
async function playChime() {
  try {
    const ctx = getAudioCtx()
    if (!ctx) return
    if (ctx.state !== 'running') {
      // Sans clic préalable, resume() reste en attente : on abandonne, sinon le son partirait en retard au premier clic
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 500))])
      if ((ctx.state as AudioContextState) !== 'running') return
    }
    const notes = [880, 1174.66]
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const start = ctx.currentTime + i * 0.18
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45)
      osc.connect(gain).connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.5)
    })
  } catch {
    // son indisponible : on ignore
  }
}

export default function NotificationBell({ align = 'end' }: { align?: 'start' | 'end' }) {
  const [items, setItems] = useState<Notif[]>([])
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const prevUnread = useRef(0)
  const loadedOnce = useRef(false)

  const load = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    // Crée le rappel « demain » si la cliente a un rendez-vous (sans effet pour les salons)
    fetch('/api/notifications/reminders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
    }).catch(() => {})
    const { data } = await supabase
      .from('user_notifications')
      .select('id, kind, title, body, link, read_at, created_at')
      .order('created_at', { ascending: false })
      .limit(20)
    const list = (data as Notif[]) || []
    const unreadNow = list.filter((n) => !n.read_at).length
    // Son seulement quand une nouvelle notification arrive (pas au premier chargement)
    if (loadedOnce.current && unreadNow > prevUnread.current) playChime()
    prevUnread.current = unreadNow
    loadedOnce.current = true
    setItems(list)
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(load, 2 * 60 * 1000)
    // Au clic, on prépare le son (le navigateur l'autorise alors). « click » et pas « pointerdown » :
    // au doigt, pointerdown ne compte pas comme une action de l'utilisateur. On garde l'écoute, car
    // le téléphone peut remettre le son en pause (appel, application en arrière-plan).
    const unlock = () => {
      const ctx = getAudioCtx()
      if (ctx && ctx.state !== 'running') ctx.resume().catch(() => {})
    }
    document.addEventListener('click', unlock, true)
    return () => {
      clearInterval(timer)
      document.removeEventListener('click', unlock, true)
    }
  }, [load])

  // Fermer le panneau en cliquant ailleurs
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const unread = items.filter((n) => !n.read_at).length

  const toggle = async () => {
    const next = !open
    setOpen(next)
    if (next && unread > 0) {
      const now = new Date().toISOString()
      await supabase.from('user_notifications').update({ read_at: now }).is('read_at', null)
      setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: now })))
    }
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label="Notifications"
        className="relative p-2 rounded-full text-gray-600 hover:bg-gray-100"
      >
        <Bell className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-nude-700 text-white text-[10px] font-bold flex items-center justify-center">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className={`absolute ${align === 'start' ? 'start-0' : 'end-0'} top-full mt-2 w-80 max-w-[90vw] bg-white rounded-2xl shadow-xl border border-gray-100 z-50 overflow-hidden`}>
          <div className="px-4 py-3 border-b border-gray-100 text-sm font-semibold text-gray-800">Notifications</div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-sm text-gray-500 text-center">Rien pour le moment.</p>
            ) : (
              items.map((n) => {
                const content = (
                  <>
                    <p className={`text-sm ${n.read_at ? 'text-gray-600' : 'text-gray-900 font-semibold'}`}>{n.title}</p>
                    {n.body && <p className="text-xs text-gray-500 mt-0.5">{n.body}</p>}
                    <p className="text-[11px] text-gray-400 mt-1">
                      {new Date(n.created_at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </>
                )
                return n.link ? (
                  <Link key={n.id} href={n.link} onClick={() => setOpen(false)} className="block px-4 py-3 border-b border-gray-50 hover:bg-gray-50">
                    {content}
                  </Link>
                ) : (
                  <div key={n.id} className="px-4 py-3 border-b border-gray-50">{content}</div>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
