'use client'

import { STAFF_COLUMNS } from '@/lib/staff-columns'
import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '../../../lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select'
import ProSidebar from '../../../components/layout/ProSidebar'
import { Receipt, ArrowLeft, Check, X, DollarSign, Calendar, User, Scissors, Calculator, Filter, RefreshCw, CreditCard, Heart } from 'lucide-react'

interface Appointment {
  id: string
  guest_name?: string
  guest_phone?: string
  service_id: string
  staff_member_id: string
  appointment_date: string
  start_time: string
  status: string
  total_price: number
  services?: { name: string; price: number }
  staff_members?: { first_name: string; last_name: string }
}

interface Transaction {
  id: string
  appointment_id: string
  amount: number
  payment_method: 'cash' | 'card' | 'mobile'
  tip_amount?: number | null
  payment_status: 'paid' | 'pending' | 'refunded'
  created_at: string
  appointments?: Appointment
}

interface StaffMember {
  id: string
  first_name: string
  last_name: string
  specialties: string[]
  is_active: boolean
}

export default function CashRegisterPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const appointmentId = searchParams.get('appointment')
  
  const [loading, setLoading] = useState(true)
  const [appointment, setAppointment] = useState<Appointment | null>(null)
  const [todayTransactions, setTodayTransactions] = useState<Transaction[]>([])
  const [filteredTransactions, setFilteredTransactions] = useState<Transaction[]>([])
  const [tipsOnly, setTipsOnly] = useState(false)
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([])
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'card'>('cash')
  const [tip, setTip] = useState<string>('')
  const [amountPaid, setAmountPaid] = useState<string>('')
  // Montant inférieur au reste à payer : acompte (il reste à payer) ou remise (terminé)
  const [shortfall, setShortfall] = useState<'deposit' | 'discount' | null>(null)
  const [paidAmount, setPaidAmount] = useState<number>(0)
  const [isProcessing, setIsProcessing] = useState(false)
  const [establishmentId, setEstablishmentId] = useState<string | null>(null)
  
  // États pour les filtres
  const [selectedStaffId, setSelectedStaffId] = useState<string>('all')
  const [startDate, setStartDate] = useState<string>('')
  const [endDate, setEndDate] = useState<string>('')
  const [showFilters, setShowFilters] = useState<boolean>(false)

  const handleStaffChange = (value: string) => {
    console.log('👤 Staff filter changed:', value)
    setSelectedStaffId(value)
  }

  useEffect(() => {
    checkAuthAndLoadData()
  }, [appointmentId])

  const checkAuthAndLoadData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      
      if (!session) {
        router.push('/professionals/login')
        return
      }

      const { data: profileData } = await supabase
        .from('profiles')
        .select('user_type')
        .eq('id', session.user.id)
        .single()

      if (profileData?.user_type !== 'professional' && profileData?.user_type !== 'admin') {
        router.push('/login')
        return
      }

      const { data: owned } = await supabase
        .from('establishments')
        .select('id')
        .eq('owner_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      // Employée : le salon de sa fiche collaboratrice
      let establishment = owned
      if (!establishment) {
        const { data: mine } = await supabase.rpc('mes_collaboratrices')
        const ids = (mine || []) as string[]
        if (ids.length > 0) {
          const { data: fiche } = await supabase
            .from('staff_members')
            .select('establishment_id')
            .in('id', ids)
            .limit(1)
            .maybeSingle()
          if (fiche?.establishment_id) establishment = { id: fiche.establishment_id }
        }
      }

      if (!establishment) return
      setEstablishmentId(establishment.id)
      console.log('🏢 ID de l établissement trouvé:', establishment.id)

      if (appointmentId) {
        await loadAppointment(appointmentId)
      }
      
      await loadStaffMembers(establishment.id)
      await loadTodayTransactions(establishment.id)
    } catch (error) {
      console.error('Erreur:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadAppointment = async (id: string) => {
    try {
      const { data, error } = await supabase
        .from('appointments')
        .select(`
          *,
          services (name, price),
          staff_members (first_name, last_name)
        `)
        .eq('id', id)
        .single()

      if (error) throw error
      if (data.client_id && !data.guest_name) {
        const { data: client } = await supabase.from('profiles').select('full_name').eq('id', data.client_id).maybeSingle()
        data.guest_name = client?.full_name
      }
      setAppointment(data)
      
      // Calculer le montant restant à payer
      const totalPrice = data.total_price || data.services?.price || 0
      const { paidAmount: paid, remainingAmount } = await calculatePaymentDetails(id, totalPrice)
      setAmountPaid(remainingAmount.toString())
      setPaidAmount(paid)
    } catch (error) {
      console.error('Erreur chargement RDV:', error)
    }
  }

  const calculatePaymentDetails = async (appointmentId: string, totalPrice: number) => {
    try {
      const { data: transactions, error } = await supabase
        .from('transactions')
        .select('amount')
        .eq('appointment_id', appointmentId)
        .eq('payment_status', 'paid')

      if (error) throw error

      const paidAmount = transactions?.reduce((sum, t) => sum + t.amount, 0) || 0
      const remainingAmount = Math.max(0, totalPrice - paidAmount)
      
      return { paidAmount, remainingAmount }
    } catch (error) {
      console.error('Erreur calcul détails paiement:', error)
      return { paidAmount: 0, remainingAmount: totalPrice }
    }
  }

  const calculateRemainingAmount = async (appointmentId: string, totalPrice: number) => {
    try {
      const { data: transactions, error } = await supabase
        .from('transactions')
        .select('amount')
        .eq('appointment_id', appointmentId)
        .eq('payment_status', 'paid')

      if (error) throw error

      const paidAmount = transactions?.reduce((sum, t) => sum + t.amount, 0) || 0
      return Math.max(0, totalPrice - paidAmount)
    } catch (error) {
      console.error('Erreur calcul montant restant:', error)
      return totalPrice
    }
  }

  const loadStaffMembers = async (estId: string) => {
    try {
      console.log('🔍 Chargement des collaborateurs pour établissement:', estId)
      
      // D'abord, vérifier s'il y a des collaborateurs sans filtre
      const { data: allStaff, error: allError } = await supabase
        .from('staff_members')
        .select(STAFF_COLUMNS)
        .limit(10)

      console.log('🔍 Tous les collaborateurs (sans filtre):', allStaff?.length || 0)
      if (allError) console.error('❌ Erreur tous les collaborateurs:', allError)

      // Ensuite, charger avec les filtres
      const { data, error } = await supabase
        .from('staff_members')
        .select(STAFF_COLUMNS)
        .eq('establishment_id', estId)
        .eq('is_active', true)
        .order('first_name', { ascending: true })

      if (error) {
        console.error('❌ Erreur base de données:', error)
        throw error
      }
      
      console.log('✅ Collaborateurs trouvés:', data?.length || 0)
      console.log('📋 Liste des collaborateurs:', data)
      
      // Ne jamais créer d'équipe fictive : la pro ajoute elle-même ses collaboratrices
      setStaffMembers(data || [])
    } catch (error) {
      console.error('❌ Erreur chargement personnel:', error)
    }
  }

  // Nom des clientes qui ont un compte
  const withClientNames = async (rows: any[]) => {
    const ids = Array.from(new Set(rows.map((t) => t.appointments?.client_id).filter(Boolean)))
    if (ids.length === 0) return rows
    const { data } = await supabase.from('profiles').select('id, full_name').in('id', ids)
    const names = new Map((data || []).map((p) => [p.id, p.full_name]))
    return rows.map((t) =>
      t.appointments && !t.appointments.guest_name
        ? { ...t, appointments: { ...t.appointments, guest_name: names.get(t.appointments.client_id) } }
        : t
    )
  }

  const loadTodayTransactions = async (estId: string) => {
    try {
      const today = new Date().toISOString().split('T')[0]
      
      const { data, error } = await supabase
        .from('transactions')
        .select(`
          *,
          appointments (
            guest_name,
            client_id,
            staff_member_id,
            services (name),
            staff_members (first_name, last_name)
          )
        `)
        .eq('establishment_id', estId)
        .gte('created_at', today)
        .order('created_at', { ascending: false })

      if (error) throw error
      const rows = await withClientNames(data || [])
      setTodayTransactions(rows)
      setFilteredTransactions(rows)
    } catch (error) {
      console.error('Erreur chargement transactions:', error)
    }
  }

  const loadFilteredTransactions = async () => {
    if (!establishmentId) return
    
    try {
      let query = supabase
        .from('transactions')
        .select(`
          *,
          appointments (
            guest_name,
            client_id,
            staff_member_id,
            services (name),
            staff_members (first_name, last_name)
          )
        `)
        .eq('establishment_id', establishmentId)

      // Appliquer le filtre de date si défini
      if (startDate) {
        query = query.gte('created_at', startDate)
      } else if (!endDate) {
        // Par défaut, utiliser aujourd'hui si aucune date n'est définie
        const today = new Date().toISOString().split('T')[0]
        query = query.gte('created_at', today)
      }

      if (endDate) {
        const endDateTime = new Date(endDate).toISOString().split('T')[0] + 'T23:59:59.999Z'
        query = query.lte('created_at', endDateTime)
      }

      query = query.order('created_at', { ascending: false })

      const { data, error } = await query

      if (error) throw error
      
      let transactions = await withClientNames(data || [])
      
      // Appliquer le filtre de collaborateur si différent de 'all'
      if (selectedStaffId !== 'all') {
        transactions = transactions.filter(t => t.appointments?.staff_member_id === selectedStaffId)
      }

      setFilteredTransactions(transactions)
    } catch (error) {
      console.error('Erreur chargement transactions filtrées:', error)
    }
  }

  const total = Number(appointment?.total_price || appointment?.services?.price || 0)
  const remaining = Math.max(0, total - paidAmount)
  const amount = parseFloat(amountPaid)
  // Déjà payé en totalité : il reste seulement à terminer le rendez-vous
  const fullyPaid = !!appointment && paidAmount > 0 && paidAmount >= total
  // Ce qui manque par rapport au prix
  const missing = !fullyPaid && total > 0 && amount > 0 && amount < remaining ? Math.round((remaining - amount) * 100) / 100 : 0

  // Pourboire facultatif : compté à part, jamais dans le prix de la prestation
  const tipAmount = tip.trim() === '' ? 0 : Number(tip)

  const processPayment = async () => {
    if (!appointment || !establishmentId) {
      console.error('Données manquantes:', { appointment, establishmentId })
      alert('Données manquantes. Veuillez réessayer.')
      return
    }
    
    // Prestation sans prix enregistré : le montant saisi fait foi
    if (!fullyPaid && (!Number.isFinite(amount) || amount <= 0 || (total > 0 && amount > remaining))) {
      alert(total > 0 ? `Indiquez un montant entre 1 et ${remaining} DA.` : 'Indiquez le montant payé.')
      return
    }

    if (!fullyPaid && (!Number.isFinite(tipAmount) || tipAmount < 0)) {
      alert('Le pourboire doit être un montant positif, ou vide.')
      return
    }
    if (missing > 0 && !shortfall) {
      alert("Choisissez : il reste à payer, ou c'est une remise.")
      return
    }

    setIsProcessing(true)
    try {
      console.log('💰 Tentative de paiement:', {
        appointment_id: appointment.id,
        establishment_id: establishmentId,
        amount: parseFloat(amountPaid),
        payment_method: paymentMethod
      })

      // 1. Le rendez-vous d'abord : si la base refuse, aucun paiement n'est enregistré
      const changes =
        missing > 0 && shortfall === 'deposit'
          ? { status: 'partial_paid' }
          : missing > 0
          ? { status: 'completed', total_price: paidAmount + amount } // remise : le prix devient ce qui est payé
          : { status: 'completed' }
      const before = { status: appointment.status, total_price: appointment.total_price }

      const { data: updated, error: appointmentError } = await supabase
        .from('appointments')
        .update(changes)
        .eq('id', appointment.id)
        .select('id')
      if (appointmentError) throw appointmentError
      if (!updated || updated.length === 0) throw new Error('Ce rendez-vous ne peut pas être modifié.')

      // 2. Le paiement ; en cas d'échec, le rendez-vous reprend son état d'avant
      if (!fullyPaid) {
        const { error: transactionError } = await supabase.from('transactions').insert({
          appointment_id: appointment.id,
          establishment_id: establishmentId,
          amount,
          payment_method: paymentMethod,
          ...(tipAmount > 0 ? { tip_amount: tipAmount } : {}),
          payment_status: 'paid',
        })
        if (transactionError) {
          const { error: undoError } = await supabase.from('appointments').update(before).eq('id', appointment.id)
          if (undoError) console.error('Rendez-vous non rétabli :', undoError)
          throw transactionError
        }
      }

      // Recharger les transactions
      await loadTodayTransactions(establishmentId)
      
      // Réinitialiser le formulaire
      setAppointment(null)
      setAmountPaid('')
      setPaymentMethod('cash')
      setTip('')
      setShortfall(null)
      
      // Afficher un message de succès
      alert(
        fullyPaid
          ? 'Rendez-vous terminé.'
          : missing > 0 && shortfall === 'deposit'
          ? `Acompte enregistré. Il reste ${missing} DA à payer.`
          : 'Paiement enregistré avec succès !'
      )
      
      // Rediriger vers la page des rendez-vous
      router.push('/professional/appointments')
    } catch (error: any) {
      console.error('❌ Erreur complète:', error)
      const errorMessage = error?.message || error?.details || 'Erreur inconnue'
      alert(`Erreur lors du paiement: ${errorMessage}`)
    } finally {
      setIsProcessing(false)
    }
  }

  const getPaymentMethodIcon = (method: string) => {
    return method === 'card' ? <CreditCard className="w-4 h-4" /> : <DollarSign className="w-4 h-4" />
  }

  const getPaymentMethodLabel = (method: string) => {
    return method === 'card' ? 'Carte' : method === 'mobile' ? 'Mobile' : 'Espèces'
  }

  const calculateTotal = () => {
    return filteredTransactions.reduce((sum, transaction) => sum + transaction.amount, 0)
  }

  const calculateByMethod = (method: string) => {
    return filteredTransactions
      .filter(t => t.payment_method === method)
      .reduce((sum, transaction) => sum + transaction.amount, 0)
  }

  const tipsOf = (method?: string) =>
    filteredTransactions.filter(t => !method || t.payment_method === method).reduce((sum, t) => sum + Number(t.tip_amount || 0), 0)

  // Filtre « Pourboires uniquement » : mêmes dates et collaborateur, seuls les paiements avec pourboire
  const tipTransactions = filteredTransactions.filter(t => Number(t.tip_amount || 0) > 0)
  const visibleTransactions = tipsOnly ? tipTransactions : filteredTransactions

  const tipCount = (method?: string) => {
    const n = tipTransactions.filter(t => !method || t.payment_method === method).length
    return `${n} pourboire${n > 1 ? 's' : ''}`
  }

  const selectedStaff = staffMembers.find(m => m.id === selectedStaffId)
  const staffLabel = selectedStaff ? [selectedStaff.first_name, selectedStaff.last_name].filter(Boolean).join(' ') : "toute l'équipe"
  const frDate = (d: string) => d.split('-').reverse().join('/')
  const periodLabel = startDate && endDate
    ? startDate === endDate ? `le ${frDate(startDate)}` : `du ${frDate(startDate)} au ${frDate(endDate)}`
    : startDate ? `depuis le ${frDate(startDate)}`
    : endDate ? `jusqu'au ${frDate(endDate)}`
    : "aujourd'hui"

  const resetFilters = () => {
    setTipsOnly(false)
    setSelectedStaffId('all')
    setStartDate('')
    setEndDate('')
    setShowFilters(false)
    loadTodayTransactions(establishmentId!)
  }

  useEffect(() => {
    loadFilteredTransactions()
  }, [selectedStaffId, startDate, endDate])

  if (loading) {
    return (
      <ProSidebar>
        <div className="flex items-center justify-center h-full">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-nude-600 mx-auto mb-4"></div>
            <p>Chargement...</p>
          </div>
        </div>
      </ProSidebar>
    )
  }

  return (
    <ProSidebar>
      <div className="p-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center space-x-4">
            <Button variant="ghost" onClick={() => router.push('/professional/appointments')}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              Retour
            </Button>
            <div>
              <h1 className="text-3xl font-bold mb-2 flex items-center">
                <Calculator className="w-8 h-8 mr-3" />
                Caisse
              </h1>
              <p className="text-gray-600">Gestion des paiements</p>
            </div>
          </div>
        </div>

        {/* Filtres */}
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center">
                <Filter className="w-5 h-5 mr-2" />
                Filtres
              </CardTitle>
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowFilters(!showFilters)}
                >
                  {showFilters ? 'Masquer' : 'Afficher'} les filtres
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Réinitialiser
                </Button>
              </div>
            </div>
          </CardHeader>
          {showFilters && (
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* Filtre montants : tout ou pourboires */}
                <div>
                  <span className="block text-sm font-medium mb-2">Afficher</span>
                  <div className="space-y-2 border border-gray-300 rounded-md p-2" role="radiogroup" aria-label="Afficher">
                    {([[false, 'Tous les paiements'], [true, 'Pourboires uniquement']] as const).map(([value, label]) => (
                      <label key={label} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-1 rounded">
                        <input
                          type="radio"
                          name="affichage"
                          checked={tipsOnly === value}
                          onChange={() => setTipsOnly(value)}
                          className="text-nude-600"
                        />
                        <span className="text-sm">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Filtre collaborateur - Version temporaire avec boutons radio */}
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Collaborateur
                  </label>
                  <div className="space-y-2 max-h-40 overflow-y-auto border border-gray-300 rounded-md p-2">
                    <label className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-1 rounded">
                      <input
                        type="radio"
                        name="collaborateur"
                        value="all"
                        checked={selectedStaffId === 'all'}
                        onChange={(e) => {
                          console.log('📻 Radio change:', e.target.value)
                          handleStaffChange(e.target.value)
                        }}
                        className="text-nude-600"
                      />
                      <span className="text-sm">Tous les collaborateurs</span>
                    </label>
                    {staffMembers.map((member) => (
                      <label key={member.id} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-1 rounded">
                        <input
                          type="radio"
                          name="collaborateur"
                          value={member.id}
                          checked={selectedStaffId === member.id}
                          onChange={(e) => {
                            console.log('📻 Radio change:', e.target.value)
                            handleStaffChange(e.target.value)
                          }}
                          className="text-nude-600"
                        />
                        <span className="text-sm">{[member.first_name, member.last_name].filter(Boolean).join(' ')}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Filtre date de début */}
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Date de début
                  </label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    placeholder="JJ/MM/AAAA"
                  />
                </div>

                {/* Filtre date de fin */}
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Date de fin
                  </label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    placeholder="JJ/MM/AAAA"
                  />
                </div>
              </div>

              {tipsOnly && (
                <div className="mt-4 p-4 rounded-lg bg-nude-50 border border-nude-200 flex flex-wrap items-center justify-between gap-2" aria-live="polite">
                  <span className="text-sm text-gray-700">
                    Pourboires de <strong>{staffLabel}</strong> · {periodLabel}
                  </span>
                  <span className="text-xl font-bold text-nude-800">
                    {tipsOf().toFixed(2)}DA <span className="text-sm font-normal text-gray-500">({tipCount()})</span>
                  </span>
                </div>
              )}
            </CardContent>
          )}
        </Card>

        {/* Statistiques du jour */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                {tipsOnly ? 'Total des pourboires' : startDate || endDate ? 'Total filtré' : 'Total du jour'}
              </CardTitle>
              <DollarSign className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {(tipsOnly ? tipsOf() : calculateTotal()).toFixed(2)}DA
              </div>
              <p className="text-xs text-muted-foreground">
                {tipsOnly ? tipCount() : `${filteredTransactions.length} transactions`}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{tipsOnly ? 'Pourboires en espèces' : 'Espèces'}</CardTitle>
              <DollarSign className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-blue-600">
                {(tipsOnly ? tipsOf('cash') : calculateByMethod('cash')).toFixed(2)}DA
              </div>
              <p className="text-xs text-muted-foreground">
                {tipsOnly ? tipCount('cash') : `${filteredTransactions.filter(t => t.payment_method === 'cash').length} paiements`}
                {!tipsOnly && tipsOf('cash') > 0 && ` · + ${tipsOf('cash').toFixed(2)}DA de pourboires`}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{tipsOnly ? 'Pourboires par carte' : 'Carte'}</CardTitle>
              <CreditCard className="h-4 w-4 text-nude-700" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-nude-700">{(tipsOnly ? tipsOf('card') : calculateByMethod('card')).toFixed(2)}DA</div>
              <p className="text-xs text-muted-foreground">
                {tipsOnly ? tipCount('card') : `${filteredTransactions.filter(t => t.payment_method === 'card').length} paiements`}
                {!tipsOnly && tipsOf('card') > 0 && ` · + ${tipsOf('card').toFixed(2)}DA de pourboires`}
              </p>
            </CardContent>
          </Card>

          {!tipsOnly && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Pourboires</CardTitle>
              <Heart className="h-4 w-4 text-nude-700" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-nude-700">{tipsOf().toFixed(2)}DA</div>
              <p className="text-xs text-muted-foreground">non compris dans le total</p>
            </CardContent>
          </Card>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Formulaire de paiement */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Receipt className="w-5 h-5 mr-2" />
                Nouveau paiement
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {appointment ? (
                <>
                  {/* Détails du rendez-vous */}
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <h3 className="font-semibold mb-3">Détails du rendez-vous</h3>
                    <div className="space-y-2">
                      <div className="flex items-center space-x-2">
                        <User className="w-4 h-4 text-gray-400" />
                        <span className="text-sm">{appointment.guest_name || 'Cliente'}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Scissors className="w-4 h-4 text-gray-400" />
                        <span className="text-sm">{appointment.services?.name}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Calendar className="w-4 h-4 text-gray-400" />
                        <span className="text-sm">
                          {new Date(appointment.appointment_date).toLocaleDateString('fr-FR')} à {appointment.start_time}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Récapitulatif du paiement */}
                  {paidAmount > 0 && (
                    <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                      <h4 className="font-medium text-sm mb-2">Récapitulatif du paiement</h4>
                      <div className="space-y-1 text-sm">
                        <div className="flex justify-between">
                          <span className="text-gray-600">Montant total:</span>
                          <span className="font-semibold">{(appointment?.total_price || appointment?.services?.price || 0).toFixed(2)}DA</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-600">Déjà payé:</span>
                          <span className="font-semibold text-green-600">{paidAmount.toFixed(2)}DA</span>
                        </div>
                        <div className="flex justify-between pt-2 border-t border-blue-200">
                          <span className="font-medium">Reste à payer:</span>
                          <span className="font-bold text-blue-600">{amountPaid}DA</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Montant */}
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      {paidAmount > 0 ? 'Montant restant à payer' : 'Montant à payer'}
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-3 text-gray-500">DA</span>
                      <input
                        type="number"
                        value={amountPaid}
                        onChange={(e) => setAmountPaid(e.target.value)}
                        className="w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-nude-500"
                        placeholder="0.00"
                        step="0.01"
                        min="0"
                      />
                    </div>
                    {paidAmount > 0 && (
                      <p className="text-xs text-gray-500 mt-1">
                        {paidAmount.toFixed(2)}DA déjà payé(s)
                      </p>
                    )}
                  </div>

                  {/* Montant inférieur au prix : acompte ou remise */}
                  {missing > 0 && (
                    <fieldset className="rounded-lg border border-amber-300 bg-amber-50 p-4">
                      <legend className="px-1 text-sm font-medium">Il manque {missing} DA</legend>
                      <div className="space-y-2">
                        <label htmlFor="shortfall-deposit" className="flex items-start gap-2 text-sm cursor-pointer">
                          <input id="shortfall-deposit" type="radio" name="shortfall" className="mt-0.5" checked={shortfall === 'deposit'} onChange={() => setShortfall('deposit')} />
                          <span><strong>Il reste à payer</strong> : acompte de {amount} DA, reste {missing} DA</span>
                        </label>
                        <label htmlFor="shortfall-discount" className="flex items-start gap-2 text-sm cursor-pointer">
                          <input id="shortfall-discount" type="radio" name="shortfall" className="mt-0.5" checked={shortfall === 'discount'} onChange={() => setShortfall('discount')} />
                          <span><strong>C&apos;est une remise</strong> : remise de {missing} DA, la cliente paie {amount} DA et le rendez-vous est terminé</span>
                        </label>
                      </div>
                    </fieldset>
                  )}

                  {/* Méthode de paiement */}
                  <div>
                    <label className="block text-sm font-medium mb-2">Méthode de paiement</label>
                    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Méthode de paiement">
                      {([['cash', 'Espèces', DollarSign], ['card', 'Carte', CreditCard]] as const).map(([value, label, Icon]) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={paymentMethod === value}
                          onClick={() => setPaymentMethod(value)}
                          className={`flex flex-col items-center justify-center gap-2 h-20 rounded-lg border-2 ${
                            paymentMethod === value
                              ? 'border-nude-700 bg-nude-50 text-nude-800 font-semibold'
                              : 'border-gray-200 text-gray-600 hover:border-nude-300'
                          }`}
                        >
                          <Icon className="w-6 h-6" />
                          <span className="text-sm">{label}</span>
                        </button>
                      ))}
                    </div>
                    {paymentMethod === 'card' && (
                      <p className="text-xs text-gray-500 mt-2">Encaissez sur votre terminal : Kalendo enregistre seulement le paiement.</p>
                    )}
                  </div>

                  {/* Pourboire facultatif */}
                  {!fullyPaid && (
                    <div>
                      <label htmlFor="tip" className="block text-sm font-medium mb-2">Pourboire (facultatif)</label>
                      <div className="relative">
                        <span className="absolute left-3 top-3 text-gray-500">DA</span>
                        <input
                          id="tip"
                          type="number"
                          value={tip}
                          onChange={(e) => setTip(e.target.value)}
                          className="w-full pl-10 pr-3 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-nude-500"
                          placeholder="0"
                          min="0"
                        />
                      </div>
                      {tipAmount > 0 && amount > 0 && (
                        <p className="text-sm font-semibold text-gray-900 mt-2">La cliente paie en tout : {amount + tipAmount} DA</p>
                      )}
                    </div>
                  )}

                  {/* Boutons d'action */}
                  <div className="flex space-x-3">
                    <Button
                      onClick={processPayment}
                      disabled={isProcessing || !amountPaid || (parseFloat(amountPaid) <= 0 && !fullyPaid) || (missing > 0 && !shortfall)}
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      {isProcessing ? (
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      ) : (
                        <Check className="w-4 h-4 mr-2" />
                      )}
                      {fullyPaid ? 'Terminer le rendez-vous' : 'Valider le paiement'}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setAppointment(null)
                        setAmountPaid('')
                        router.push('/professional/appointments')
                      }}
                    >
                      <X className="w-4 h-4 mr-2" />
                      Annuler
                    </Button>
                  </div>
                </>
              ) : (
                <div className="text-center py-8">
                  <Receipt className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    Aucun rendez-vous sélectionné
                  </h3>
                  <p className="text-gray-600 mb-4">
                    Sélectionnez un rendez-vous terminé pour enregistrer un paiement
                  </p>
                  <Button onClick={() => router.push('/professional/appointments')}>
                    Voir les rendez-vous
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Transactions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <span className="flex items-center">
                  <Receipt className="w-5 h-5 mr-2" />
                  {tipsOnly ? 'Pourboires' : startDate || endDate ? 'Transactions filtrées' : 'Transactions du jour'}
                </span>
                <span className="text-sm font-normal text-gray-500">
                  {startDate || endDate ? periodLabel : new Date().toLocaleDateString('fr-FR')}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              {visibleTransactions.length > 0 ? (
                <div className="space-y-3">
                  {visibleTransactions.map((transaction) => (
                    <div key={transaction.id} className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-1">
                          {getPaymentMethodIcon(transaction.payment_method)}
                          <span className="font-medium">
                            {transaction.appointments?.guest_name || 'Cliente'}
                          </span>
                          <span className="text-sm text-gray-500">
                            {transaction.appointments?.services?.name}
                          </span>
                        </div>
                        <div className="flex items-center space-x-2 text-xs text-gray-500">
                          <User className="w-3 h-3" />
                          <span>
                            {transaction.appointments?.staff_members?.first_name} {transaction.appointments?.staff_members?.last_name}
                          </span>
                          <span>•</span>
                          <span>
                            {(startDate || endDate) && `${new Date(transaction.created_at).toLocaleDateString('fr-FR')} `}
                            {new Date(transaction.created_at).toLocaleTimeString('fr-FR', {
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-green-600">
                          {(tipsOnly ? Number(transaction.tip_amount) : transaction.amount).toFixed(2)}DA
                        </div>
                        {!tipsOnly && Number(transaction.tip_amount || 0) > 0 && (
                          <div className="text-xs text-nude-700">+ {Number(transaction.tip_amount).toFixed(2)}DA pourboire</div>
                        )}
                        <div className="text-xs text-gray-500">
                          {getPaymentMethodLabel(transaction.payment_method)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8">
                  <Receipt className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    {tipsOnly ? 'Aucun pourboire' : startDate || endDate ? 'Aucune transaction trouvée' : 'Aucune transaction aujourd\'hui'}
                  </h3>
                  <p className="text-gray-600">
                    {tipsOnly
                      ? 'Aucun paiement affiché ne comporte de pourboire'
                      : startDate || endDate 
                      ? 'Essayez d\'ajuster les filtres pour voir les transactions'
                      : 'Les paiements apparaîtront ici'
                    }
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </ProSidebar>
  )
}
