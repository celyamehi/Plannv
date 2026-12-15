'use client'

// Employée dont l'accès a été désactivé par la gérante : son compte existe toujours, elle ne peut rien faire ici.
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'

export default function AccesDesactivePage() {
  const router = useRouter()

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.replace('/professionals/login')
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm border border-gray-100 space-y-4">
        <h1 className="text-xl font-bold text-gray-900">Accès désactivé</h1>
        <p className="text-sm text-gray-600">
          Votre accès au planning du salon a été désactivé par la gérante. Votre compte existe toujours :
          si la gérante vous réactive, reconnectez-vous et votre espace sera de nouveau disponible.
        </p>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full rounded-xl border border-gray-200 py-2.5 text-sm font-semibold"
        >
          Se déconnecter
        </button>
      </div>
    </main>
  )
}
