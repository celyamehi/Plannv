'use client'

// Confirmation avant de quitter une inscription commencée.
// - Liens internes (logo, « Retour à l'accueil ») : passer par navigate(href)
// - Bouton « précédent » du navigateur : intercepté
// - Fermeture / rechargement de l'onglet : alerte native du navigateur
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

export function useLeaveConfirm(active: boolean, label = "l'inscription") {
  const router = useRouter()
  const [pending, setPending] = useState<string | null>(null)
  const activeRef = useRef(active)
  activeRef.current = active
  const guardPushed = useRef(false)

  // Onglet fermé / rechargé
  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [active])

  // Bouton « précédent » du navigateur
  useEffect(() => {
    if (!active) return
    if (!guardPushed.current) {
      window.history.pushState({ kalendoLeaveGuard: true }, '', window.location.href)
      guardPushed.current = true
    }
    const onPopState = () => {
      if (!activeRef.current) return
      window.history.pushState({ kalendoLeaveGuard: true }, '', window.location.href)
      setPending('__back__')
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [active])

  const navigate = useCallback(
    (href: string) => {
      if (activeRef.current) setPending(href)
      else router.push(href)
    },
    [router]
  )

  const leave = () => {
    const target = pending
    setPending(null)
    activeRef.current = false
    if (target === '__back__') window.history.go(-2)
    else if (target) router.push(target)
  }

  const dialog = pending ? (
    <div className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="leave-title">
      <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl">
        <h2 id="leave-title" className="text-lg font-bold text-gray-900">Quitter {label} ?</h2>
        <p className="text-sm text-gray-600 mt-2">Les informations que vous avez saisies seront perdues.</p>
        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
          <button onClick={leave} className="px-4 py-2.5 rounded-xl text-sm font-medium text-gray-700 border border-gray-200 hover:bg-gray-50">
            Oui, quitter
          </button>
          <button
            autoFocus
            onClick={() => setPending(null)}
            className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white bg-nude-700 hover:bg-nude-800"
          >
            Continuer {label}
          </button>
        </div>
      </div>
    </div>
  ) : null

  return { navigate, dialog }
}
