'use client'

// Charge Google Traduction seulement si la visiteuse a choisi l'arabe ou l'anglais.
// En français (la grande majorité), aucun script Google n'est chargé.
import { useEffect } from 'react'
import { readLang } from '@/lib/language'

declare global {
  interface Window {
    google?: any
    kalendoTranslateInit?: () => void
  }
}

export default function GoogleTranslate() {
  useEffect(() => {
    if (readLang() === 'fr' || document.getElementById('kalendo-gt-script')) return

    const holder = document.createElement('div')
    holder.id = 'google_translate_element'
    holder.style.display = 'none'
    document.body.appendChild(holder)

    window.kalendoTranslateInit = () => {
      if (!window.google?.translate?.TranslateElement) return
      new window.google.translate.TranslateElement(
        { pageLanguage: 'fr', includedLanguages: 'ar,en', autoDisplay: false },
        'google_translate_element'
      )
    }
    const script = document.createElement('script')
    script.id = 'kalendo-gt-script'
    script.src = 'https://translate.google.com/translate_a/element.js?cb=kalendoTranslateInit'
    script.async = true
    document.body.appendChild(script)
  }, [])

  return null
}
