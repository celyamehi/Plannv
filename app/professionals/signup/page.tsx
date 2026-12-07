'use client'

import { salonSlug } from '@/lib/salon-slug'
import { validateSalonLocation } from '../../../lib/location-validation'
import TermsCheckbox from '../../../components/legal/TermsCheckbox'
import AuthTopBar from '../../../components/auth/AuthTopBar'
import { useLeaveConfirm } from '../../../components/auth/LeaveConfirm'
import { termsAcceptanceMetadata, TERMS_REQUIRED_MESSAGE } from '../../../lib/legal'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { supabase } from '../../../lib/supabase/client'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card'
import { ArrowLeft, Building, MapPin, Phone, Mail, Check, Loader2 } from 'lucide-react'
import LocationPicker from '../../../components/ui/LocationPicker'
import PhoneInputWithCountry from '../../../components/ui/PhoneInputWithCountry'
import GoogleAuthButton from '@/components/auth/GoogleAuthButton'
import GuideTour from '@/components/guide/GuideTour'

export default function ProfessionalSignupPage() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [checkingAuth, setCheckingAuth] = useState(true)
  const [existingUser, setExistingUser] = useState<{ id: string; email: string; fullName: string; userType: string; phone: string; termsAccepted: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Vérifier si l'utilisateur est déjà connecté
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        
        if (session) {
          // Vérifier si l'utilisateur a déjà un établissement
          const { data: establishment, error: salonError } = await supabase
            .from('establishments')
            .select('id')
            .eq('owner_id', session.user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle()

          if (salonError) {
            setError('Impossible de vérifier votre salon. Rechargez la page avant de continuer.')
            return
          }
          if (establishment) {
            // A déjà un établissement, rediriger vers le dashboard
            router.push('/professional/pro-dashboard')
            return
          }

          // Salon préinscrit demandé : en attente de vérification, pas de nouvelle inscription
          if (!new URLSearchParams(window.location.search).has('nouveau')) {
            const mine = await fetch('/api/claims/mine', { headers: { Authorization: `Bearer ${session.access_token}` } })
              .then((r) => r.json())
              .catch(() => null)
            if (mine?.claim?.status === 'pending') {
              router.replace('/revendiquer/en-attente')
              return
            }
          }

          // Accord aux CGU : lu sur le serveur, la session gardée peut dater
          const { data: live } = await supabase.auth.getUser()

          // Récupérer le profil
          const { data: profile } = await supabase
            .from('profiles')
            .select('full_name, phone, user_type')
            .eq('id', session.user.id)
            .single()

          // Utilisateur connecté sans établissement, passer directement à l'étape 2
          setExistingUser({
            id: session.user.id,
            email: session.user.email || '',
            fullName: profile?.full_name || '',
            userType: profile?.user_type || 'client',
            phone: profile?.phone || '',
            termsAccepted: !!live?.user?.user_metadata?.terms_accepted_at
          })
          setStep(2)
        }
      } catch (error) {
        console.error('Erreur vérification auth:', error)
      } finally {
        setCheckingAuth(false)
      }
    }

    checkAuth()
  }, [router])

  // Étape 1: Informations personnelles
  const [personalInfo, setPersonalInfo] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })

  // Étape 2: Informations établissement
  const [establishmentInfo, setEstablishmentInfo] = useState({
    establishmentName: '',
    category: 'institut',
    address: '',
    city: '',
    postalCode: '',
    latitude: null as number | null,
    longitude: null as number | null,
    phone: '',
    description: '',
  })

  // Inscription commencée : demander confirmation avant de quitter la page
  const started =
    !loading &&
    (step === 2 ||
      Object.entries(personalInfo).some(([k, v]) => k !== 'confirmPassword' && !!v) ||
      !!establishmentInfo.establishmentName)
  const { navigate, dialog: leaveDialog } = useLeaveConfirm(started)

  const categories = [
    { value: 'institut', label: 'Institut de beauté' },
    { value: 'manucure', label: 'Manucure & Pédicure' },
    { value: 'spa', label: 'Spa' },
    { value: 'barbier', label: 'Barbier' },
    { value: 'coiffeur', label: 'Coiffeur' },
    { value: 'medecine_esthetique', label: 'Médecine esthétique' },
  ]

  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [termsError, setTermsError] = useState(false)

  const handlePersonalSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    if (!acceptedTerms) {
      setTermsError(true)
      setError(TERMS_REQUIRED_MESSAGE)
      return
    }

    // Validation
    if (personalInfo.password !== personalInfo.confirmPassword) {
      setError('Les mots de passe ne correspondent pas')
      return
    }

    if (personalInfo.password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères')
      return
    }

    setError(null)
    setStep(2)
  }

  const handleEstablishmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    // Un compte déjà connecté a pu accepter les CGU avant (inscription Google)
    if (!existingUser?.termsAccepted && !acceptedTerms) {
      setTermsError(true)
      setError(TERMS_REQUIRED_MESSAGE)
      if (!existingUser) setStep(1)
      return
    }
    const locationError = validateSalonLocation(establishmentInfo)
    if (locationError) {
      setError(locationError)
      return
    }
    setLoading(true)
    setError(null)

    try {
      let userId: string

      // Si l'utilisateur est déjà connecté, utiliser son ID
      if (existingUser) {
        userId = existingUser.id

        if (!existingUser.termsAccepted) {
          const { error: termsFailed } = await supabase.auth.updateUser({ data: termsAcceptanceMetadata() })
          if (termsFailed) throw termsFailed
        }
        // Profil « client » créé automatiquement par la base : il devient professionnel avec son salon.
        // Les 30 jours d'essai sont posés par la base.
        if (existingUser.userType === 'client') {
          const { data: upgraded, error: upgradeError } = await supabase
            .from('profiles')
            .update({ user_type: 'professional', phone: existingUser.phone || establishmentInfo.phone, updated_at: new Date().toISOString() })
            .eq('id', existingUser.id)
            .select('id')
          if (upgradeError) throw upgradeError
          if (!upgraded || upgraded.length === 0) throw new Error("Votre compte n'a pas pu devenir professionnel. Réessayez.")
        }
      } else {
        // Sinon, créer le compte utilisateur
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: personalInfo.email,
          password: personalInfo.password,
          options: {
            data: {
              ...termsAcceptanceMetadata(),
              full_name: personalInfo.fullName,
              phone: personalInfo.phone,
              user_type: 'professional'
            }
          }
        })

        if (authError) throw authError
        if (!authData.user) throw new Error('Erreur lors de la création du compte')

        userId = authData.user.id

        // Calculer la date de fin d'essai gratuit (30 jours)
        const trialEndsAt = new Date()
        trialEndsAt.setDate(trialEndsAt.getDate() + 30)

        // Créer le profil avec l'essai activé automatiquement
        const { error: profileError } = await supabase
          .from('profiles')
          .insert({
            id: authData.user.id,
            email: authData.user.email,
            user_type: 'professional',
            full_name: personalInfo.fullName,
            phone: personalInfo.phone,
            subscription_status: 'trial',
            trial_ends_at: trialEndsAt.toISOString(),
            subscription_ends_at: trialEndsAt.toISOString(),
          })

        if (profileError) {
          // Si le profil existe déjà, faire un update
          if (profileError.message.includes('duplicate')) {
            const { error: updateError } = await supabase
              .from('profiles')
              .update({
                user_type: 'professional',
                full_name: personalInfo.fullName,
                phone: personalInfo.phone,
                subscription_status: 'trial',
                trial_ends_at: trialEndsAt.toISOString(),
                subscription_ends_at: trialEndsAt.toISOString(),
              })
              .eq('id', authData.user.id)
            if (updateError) throw updateError
          } else {
            throw profileError
          }
        }
      }

      // Créer l'établissement
      // Nom déjà pris : on essaie avec la ville, puis avec un numéro
      let establishmentError: any = null
      for (let n = 0; n < 8; n++) {
        const { error } = await supabase
        .from('establishments')
        .insert({
          owner_id: userId,
          name: establishmentInfo.establishmentName,
          slug: salonSlug(establishmentInfo.establishmentName, establishmentInfo.city, n),
          category: establishmentInfo.category,
          address: establishmentInfo.address,
          city: establishmentInfo.city,
          postal_code: establishmentInfo.postalCode,
          latitude: establishmentInfo.latitude,
          longitude: establishmentInfo.longitude,
          phone: establishmentInfo.phone,
          description: establishmentInfo.description,
          is_active: true,
        })
        establishmentError = error
        if (!error || error.code !== '23505') break
      }

      if (establishmentError) throw establishmentError

      // Envoi de l'e-mail de félicitations et bienvenue pro terminé (non-bloquant)
      const recipientEmail = existingUser ? existingUser.email : personalInfo.email
      const recipientName = existingUser ? existingUser.fullName : personalInfo.fullName
      if (recipientEmail) {
        fetch('/api/send-welcome-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token || ''}` },
          body: JSON.stringify({
            fullName: recipientName,
            userType: 'professional_completed',
            establishmentName: establishmentInfo.establishmentName
          })
        }).catch(e => console.warn('Erreur envoi email pro terminé:', e))
      }

      // Rediriger vers le dashboard professionnel
      router.push('/professional/pro-dashboard')
    } catch (error: any) {
      setError(error.message)
    } finally {
      setLoading(false)
    }
  }

  // Afficher un loader pendant la vérification
  if (checkingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-nude-600 mx-auto mb-4" />
          <p className="text-gray-600">Chargement...</p>
        </div>
      </div>
    )
  }

  if (step === 1) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        <AuthTopBar onNavigate={navigate} />
        <GuideTour tour="inscription-pro" />
        {leaveDialog}
        <div className="flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md">

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <ArrowLeft className="w-5 h-5 mr-2 cursor-pointer" onClick={() => navigate('/')} />
                Inscription Professionnel
              </CardTitle>
              <CardDescription>
                Étape 1 sur 2 : Vos informations personnelles
              </CardDescription>
            </CardHeader>
            <CardContent>
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm mb-4">
                  {error}
                </div>
              )}

              {/* Bouton Google pour professionnels */}
              <div className="mb-4">
                <div className="mb-4">
                  <TermsCheckbox
                    checked={acceptedTerms}
                    onChange={(v) => {
                      setAcceptedTerms(v)
                      if (v) {
                        setTermsError(false)
                        setError(null)
                      }
                    }}
                    audience="pro"
                    error={termsError}
                  />
                </div>
                <GoogleAuthButton
                  userType="professional"
                  text="S'inscrire avec Google (Pro)"
                  onError={(msg) => setError(msg)}
                  beforeStart={() => {
                    if (acceptedTerms) return true
                    setTermsError(true)
                    setError(TERMS_REQUIRED_MESSAGE)
                    return false
                  }}
                />
                <div className="flex items-center gap-3 my-4">
                  <div className="flex-1 h-px bg-gray-200"></div>
                  <span className="text-xs uppercase text-gray-400 font-semibold tracking-wider">ou par email</span>
                  <div className="flex-1 h-px bg-gray-200"></div>
                </div>
              </div>

              <form onSubmit={handlePersonalSubmit} className="space-y-4">

                <div className="space-y-2">
                  <label htmlFor="fullName" className="text-sm font-medium">
                    Nom complet
                  </label>
                  <Input
                    id="fullName"
                    type="text"
                    placeholder="Votre nom"
                    value={personalInfo.fullName}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, fullName: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="email" className="text-sm font-medium">
                    Email professionnel
                  </label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="votre@email.com"
                    value={personalInfo.email}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, email: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="phone" className="text-sm font-medium">
                    Téléphone professionnel *
                  </label>
                  <PhoneInputWithCountry
                    id="phone"
                    name="phone"
                    value={personalInfo.phone}
                    onChange={(val) => setPersonalInfo({ ...personalInfo, phone: val })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="password" className="text-sm font-medium">
                    Mot de passe
                  </label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={personalInfo.password}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, password: e.target.value })}
                    required
                  />
                  <p className="text-xs text-gray-500">
                    Minimum 8 caractères
                  </p>
                </div>

                <div className="space-y-2">
                  <label htmlFor="confirmPassword" className="text-sm font-medium">
                    Confirmer le mot de passe
                  </label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder="••••••••"
                    value={personalInfo.confirmPassword}
                    onChange={(e) => setPersonalInfo({ ...personalInfo, confirmPassword: e.target.value })}
                    required
                  />
                </div>

                <div className="text-xs text-gray-600">
                  En créant un compte, vous acceptez nos{' '}
                  <Link href="/terms" className="text-nude-600 hover:text-nude-700">
                    Conditions d'utilisation
                  </Link>{' '}
                  et notre{' '}
                  <Link href="/privacy" className="text-nude-600 hover:text-nude-700">
                    Politique de confidentialité
                  </Link>
                </div>

                <Button 
                  type="submit" 
                  data-guide="valider"
                  className="w-full bg-gradient-to-r from-nude-600 to-warm-600"
                >
                  Continuer →
                </Button>
              </form>

              <div className="mt-6 space-y-3">
                <div className="text-center text-sm">
                  <span className="text-gray-600">Vous avez déjà un compte ? </span>
                  <Link href="/login?type=professional" className="text-nude-600 hover:text-nude-700 font-medium">
                    Se connecter
                  </Link>
                </div>

                <div className="text-center text-sm">
                  <Link href="/signup" className="text-nude-600 hover:text-nude-700">
                    Vous êtes un client ? Inscription client →
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
        </div>
      </div>
    )
  }

  if (step === 2) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
        <AuthTopBar onNavigate={navigate} />
        <GuideTour tour="inscription-pro-salon" />
        {leaveDialog}
        <div className="flex items-center justify-center p-4 py-10">
        <div className="w-full max-w-md">

          {existingUser && (
            <div className="mb-4 rounded-xl border border-gray-200 bg-white p-4 text-sm text-gray-700">
              Connecté avec <strong className="break-all">{existingUser.email}</strong>. Aucun salon n&apos;est rattaché à ce compte.{' '}
              {existingUser.userType === 'client' && 'Il deviendra un compte professionnel à la fin de cette étape. '}
              <button
                type="button"
                className="text-nude-700 font-medium underline underline-offset-2"
                onClick={async () => {
                  await supabase.auth.signOut()
                  window.location.href = '/login?type=professional'
                }}
              >
                Changer de compte
              </button>
            </div>
          )}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                {!existingUser && (
                  <ArrowLeft className="w-5 h-5 mr-2 cursor-pointer" onClick={() => setStep(1)} />
                )}
                <Building className="w-5 h-5 mr-2" />
                {existingUser ? 'Créer votre établissement' : 'Informations de l\'établissement'}
              </CardTitle>
              <CardDescription>
                {existingUser 
                  ? `Bienvenue ${existingUser.fullName} ! Configurez votre établissement pour commencer.`
                  : 'Étape 2 sur 2 : Détails de votre établissement'
                }
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleEstablishmentSubmit} className="space-y-4">
                {error && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-600 text-sm">
                    {error}
                  </div>
                )}

                <div className="space-y-2">
                  <label htmlFor="establishmentName" className="text-sm font-medium">
                    Nom de l'établissement *
                  </label>
                  <Input
                    id="establishmentName"
                    type="text"
                    placeholder="Ex : Salon Élégance Alger, Barber Club Oran..."
                    value={establishmentInfo.establishmentName}
                    onChange={(e) => setEstablishmentInfo({ ...establishmentInfo, establishmentName: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="category" className="text-sm font-medium">
                    Catégorie *
                  </label>
                  <select
                    id="category"
                    value={establishmentInfo.category}
                    onChange={(e) => setEstablishmentInfo({ ...establishmentInfo, category: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-nude-600"
                    required
                  >
                    {categories.map((cat) => (
                      <option key={cat.value} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2" data-guide="localisation">
                  <label className="text-sm font-medium">
                    Adresse & Localisation de l'établissement *
                  </label>
                  <LocationPicker
                    onLocationSelect={(location) => {
                      setEstablishmentInfo(prev => ({
                        ...prev,
                        address: location.address,
                        city: location.city,
                        postalCode: location.postalCode,
                        latitude: location.latitude,
                        longitude: location.longitude,
                      }))
                    }}
                    initialLocation={{
                      address: establishmentInfo.address,
                      city: establishmentInfo.city,
                      postalCode: establishmentInfo.postalCode,
                      latitude: establishmentInfo.latitude,
                      longitude: establishmentInfo.longitude,
                    }}
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="establishmentPhone" className="text-sm font-medium">
                    Téléphone de l'établissement *
                  </label>
                  <PhoneInputWithCountry
                    id="establishmentPhone"
                    name="establishmentPhone"
                    value={establishmentInfo.phone}
                    onChange={(val) => setEstablishmentInfo({ ...establishmentInfo, phone: val })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label htmlFor="description" className="text-sm font-medium">
                    Description
                  </label>
                  <textarea
                    id="description"
                    placeholder="Décrivez votre établissement, vos services, votre ambiance..."
                    value={establishmentInfo.description}
                    onChange={(e) => setEstablishmentInfo({ ...establishmentInfo, description: e.target.value })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-nude-600 min-h-[100px] resize-none"
                    rows={4}
                  />
                </div>

                {existingUser && !existingUser.termsAccepted && (
                  <TermsCheckbox
                    id="accept-terms-salon"
                    audience="pro"
                    checked={acceptedTerms}
                    onChange={(v) => {
                      setAcceptedTerms(v)
                      setTermsError(false)
                    }}
                    error={termsError}
                  />
                )}

                <Button type="submit" data-guide="valider" className="w-full bg-gradient-to-r from-nude-600 to-warm-600" disabled={loading}>
                  {loading ? 'Création du compte...' : 'Créer mon compte professionnel'}
                </Button>
              </form>

              <div className="mt-6 space-y-3">
                <div className="text-center text-sm">
                  <span className="text-gray-600">Vous avez déjà un compte ? </span>
                  <Link href="/login?type=professional" className="text-nude-600 hover:text-nude-700 font-medium">
                    Se connecter
                  </Link>
                </div>

                <div className="text-center text-sm">
                  <Link href="/signup" className="text-nude-600 hover:text-nude-700">
                    Vous êtes un client ? Inscription client →
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
        </div>
      </div>
    )
  }

  return null
}
