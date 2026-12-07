// Langues du site. Le français est la langue d'origine ; l'arabe et l'anglais sont traduits
// automatiquement par Google Traduction. Le choix est gardé dans le cookie « googtrans »
// (celui que lit Google), au format /fr/ar.

export type Lang = 'fr' | 'ar' | 'en'

export const LANGUAGES: { code: Lang; label: string; short: string }[] = [
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'ar', label: 'العربية', short: 'ع' },
  { code: 'en', label: 'English', short: 'EN' },
]

export function readLang(): Lang {
  if (typeof document === 'undefined') return 'fr'
  const m = document.cookie.match(/(?:^|;\s*)googtrans=\/fr\/(ar|en)(?:;|$)/)
  return (m?.[1] as Lang) || 'fr'
}

/** Domaines où Google peut aussi avoir posé son cookie (ex. .kalendo.space) */
function cookieDomains() {
  const host = window.location.hostname
  if (host === 'localhost' || /^[\d.]+$/.test(host)) return [null]
  const parts = host.split('.')
  const root = parts.slice(-2).join('.')
  return [null, host, '.' + host, '.' + root]
}

export function setLang(lang: Lang) {
  const domains = cookieDomains()
  // Effacer toutes les copies, sinon une ancienne langue peut revenir
  for (const d of domains) {
    document.cookie = `googtrans=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT${d ? `; domain=${d}` : ''}`
  }
  if (lang !== 'fr') {
    const maxAge = 60 * 60 * 24 * 365
    for (const d of domains.slice(0, 2)) {
      document.cookie = `googtrans=/fr/${lang}; path=/; max-age=${maxAge}; SameSite=Lax${d ? `; domain=${d}` : ''}`
    }
  }
  window.location.reload()
}

/**
 * Script lancé avant React (dans <head>) :
 * - met la page en arabe de droite à gauche tout de suite (pas de saut à l'affichage)
 * - empêche les plantages connus quand Google Traduction modifie la page sous React
 *   (React essaie de retirer un texte que Google a déjà remplacé)
 */
export const EARLY_LANGUAGE_SCRIPT = `(function(){try{
var m=document.cookie.match(/(?:^|;\\s*)googtrans=\\/fr\\/(ar|en)(?:;|$)/);if(!m)return;
var l=m[1],h=document.documentElement;h.setAttribute('data-lang',l);
if(l==='ar'){h.setAttribute('dir','rtl');}
var P=Node.prototype,rc=P.removeChild,ib=P.insertBefore;
P.removeChild=function(c){if(c.parentNode!==this){return c;}return rc.apply(this,arguments);};
P.insertBefore=function(n,r){if(r&&r.parentNode!==this){return n;}return ib.apply(this,arguments);};
}catch(e){}})();`
