'use client'

import { STAFF_COLUMNS } from '@/lib/staff-columns'
import { useState, useEffect } from 'react'
import { supabase } from '../../../lib/supabase/client'
import { Plus, Edit, Trash2, Mail, Phone, Check } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card'
import { Button } from '../../../components/ui/button'
import { Input } from '../../../components/ui/input'
import ProSidebar from '../../../components/layout/ProSidebar'

interface StaffMember {
  id: string
  first_name: string
  last_name: string
  email: string
  phone: string
  specialties: string[]
  is_active: boolean
  title?: string | null
}

interface Service {
  id: string
  name: string
  category: string
}

export default function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingMember, setEditingMember] = useState<StaffMember | null>(null)
  const [establishmentId, setEstablishmentId] = useState<string | null>(null)
  const [offre, setOffre] = useState<string>('solo')
  const [invitesOpen, setInvitesOpen] = useState<string | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteBusy, setInviteBusy] = useState(false)
  const [inviteError, setInviteError] = useState('')
  const [invitePassword, setInvitePassword] = useState('')
  const [linkedIds, setLinkedIds] = useState<Set<string>>(new Set())
  const [encaisseIds, setEncaisseIds] = useState<Set<string>>(new Set())
  const [encaisseBusy, setEncaisseBusy] = useState<string | null>(null)
  const [inviteResult, setInviteResult] = useState<{ email: string; password: string; link: string } | null>(null)
  const [selectedServices, setSelectedServices] = useState<Set<string>>(new Set())

  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    title: '',
    is_active: true,
  })

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return

      const { data: establishment } = await supabase
        .from('establishments')
        .select('id')
        .eq('owner_id', session.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      const { data: prof } = await supabase.from('profiles').select('offre').eq('id', session.user.id).single()
      setOffre(prof?.offre || 'solo')

      if (establishment) {
        setEstablishmentId(establishment.id)

        // Récupérer les services
        const { data: servicesData } = await supabase
          .from('services')
          .select('id, name, category')
          .eq('establishment_id', establishment.id)
          .eq('is_active', true)
          .order('category', { ascending: true })

        setServices(servicesData || [])

        // Récupérer le personnel
        const { data: staffData, error } = await supabase
          .from('staff_members')
          .select(STAFF_COLUMNS)
          .eq('establishment_id', establishment.id)
          .order('first_name', { ascending: true })

        if (error) throw error

        const { data: contacts, error: contactsError } = await supabase.rpc('staff_contacts', { p_establishment: establishment.id })
        if (contactsError) throw contactsError
        const contactById = new Map(
          ((contacts || []) as { id: string; email: string | null; phone: string | null }[]).map((c) => [c.id, c])
        )
        
        // S'assurer que specialties est un tableau
        const parsedStaff = (staffData || []).map(member => ({
          ...member,
          email: contactById.get(member.id)?.email || '',
          phone: contactById.get(member.id)?.phone || '',
          specialties: Array.isArray(member.specialties) 
            ? member.specialties 
            : []
        }))
        
        setStaff(parsedStaff)

        // Fiches qui ont déjà leur compte : le bouton de création disparaît
        const { data: { session } } = await supabase.auth.getSession()
        const linkedRes = await fetch(`/api/staff/linked?establishmentId=${encodeURIComponent(establishment.id)}`, {
          headers: { Authorization: `Bearer ${session?.access_token || ''}` },
        })
        if (linkedRes.ok) {
          const linkedData = await linkedRes.json()
          setLinkedIds(new Set<string>(linkedData.ids || []))
          setEncaisseIds(new Set<string>(linkedData.encaisse || []))
        }
      }
    } catch (error) {
      console.error('Erreur:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!establishmentId) return

    try {
      const specialtiesArray = Array.from(selectedServices)
      
      if (editingMember) {
        const { error } = await supabase
          .from('staff_members')
          .update({
            ...formData,
            specialties: specialtiesArray
          })
          .eq('id', editingMember.id)

        if (error) throw error
      } else {
        const { error } = await supabase
          .from('staff_members')
          .insert({
            ...formData,
            specialties: specialtiesArray,
            establishment_id: establishmentId,
          })

        if (error) throw error
      }

      setFormData({
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        title: '',
        is_active: true,
      })
      setSelectedServices(new Set())
      setEditingMember(null)
      setShowForm(false)
      fetchData()
    } catch (error: any) {
      console.error('Erreur:', error)
      alert('Erreur: ' + error.message)
    }
  }

  // La gérante crée le compte de l'employée (email + mot de passe) : accès immédiat
  const createAccount = async (memberId: string) => {
    setInviteBusy(true)
    setInviteError('')
    setInviteResult(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/staff/create-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
        body: JSON.stringify({ staffMemberId: memberId, email: inviteEmail.trim(), password: invitePassword }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Création du compte impossible.')
      setInviteResult({ email: data.email, password: invitePassword, link: data.link })
      setInvitePassword('')
    } catch (e: any) {
      setInviteError(e.message)
    } finally {
      setInviteBusy(false)
    }
  }

  const handleEdit = (member: StaffMember) => {
    setEditingMember(member)
    setFormData({
      first_name: member.first_name,
      last_name: member.last_name,
      email: member.email,
      phone: member.phone,
      title: member.title || '',
      is_active: member.is_active,
    })
    setSelectedServices(new Set(member.specialties))
    setShowForm(true)
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer ce collaborateur ?')) return

    try {
      const { error } = await supabase
        .from('staff_members')
        .delete()
        .eq('id', id)

      if (error) throw error
      fetchData()
    } catch (error: any) {
      console.error('Erreur:', error)
      alert('Erreur: ' + error.message)
    }
  }

  const toggleActive = async (member: StaffMember) => {
    try {
      const { error } = await supabase
        .from('staff_members')
        .update({ is_active: !member.is_active })
        .eq('id', member.id)

      if (error) throw error
      fetchData()
    } catch (error: any) {
      console.error('Erreur:', error)
    }
  }

  const toggleServiceSelection = (serviceId: string) => {
    const newSelection = new Set(selectedServices)
    if (newSelection.has(serviceId)) {
      newSelection.delete(serviceId)
    } else {
      newSelection.add(serviceId)
    }
    setSelectedServices(newSelection)
  }

  // Grouper les services par catégorie
  const servicesByCategory = services.reduce((acc, service) => {
    const category = service.category || 'Autres'
    if (!acc[category]) {
      acc[category] = []
    }
    acc[category].push(service)
    return acc
  }, {} as Record<string, Service[]>)

  // Obtenir les noms des services à partir des IDs
  const getServiceNames = (serviceIds: string[]) => {
    return serviceIds
      .map(id => services.find(s => s.id === id)?.name)
      .filter(Boolean)
      .join(', ')
  }

  return (
    <ProSidebar>
      <div className="p-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold mb-2">Gestion de l'équipe</h1>
            <p className="text-gray-600">Gérez vos collaborateurs et leurs spécialités</p>
          </div>
          <Button
            onClick={() => {
              setShowForm(!showForm)
              setEditingMember(null)
              setSelectedServices(new Set())
              setFormData({
                first_name: '',
                last_name: '',
                email: '',
                phone: '',
                title: '',
                is_active: true,
              })
            }}
            className="bg-gradient-to-r from-nude-600 to-warm-600"
          >
            <Plus className="w-4 h-4 mr-2" />
            Ajouter un collaborateur
          </Button>
        </div>

        {/* Form */}
        {showForm && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>
                {editingMember ? 'Modifier le collaborateur' : 'Nouveau collaborateur'}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Prénom *
                    </label>
                    <Input
                      type="text"
                      value={formData.first_name}
                      onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                      placeholder="Prénom"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Nom *
                    </label>
                    <Input
                      type="text"
                      value={formData.last_name}
                      onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                      placeholder="Nom"
                      required
                    />
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Email *
                    </label>
                    <Input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="email@exemple.com (facultatif)"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Téléphone *
                    </label>
                    <Input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      placeholder="0551 23 45 67"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">Rôle</label>
                  <Input
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="ex. Manager, Esthéticienne, Masseuse"
                  />
                </div>

                {/* Sélection des spécialités */}
                <div>
                  <label className="block text-sm font-medium mb-3">
                    Spécialités / Services proposés *
                  </label>
                  <p className="text-sm text-gray-600 mb-4">
                    Sélectionnez les services que ce collaborateur peut effectuer
                  </p>

                  {services.length === 0 ? (
                    <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <p className="text-sm text-yellow-800">
                        Aucun service disponible. Veuillez d'abord créer des services dans la section "Services".
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4 max-h-96 overflow-y-auto border border-gray-200 rounded-lg p-4">
                      {Object.entries(servicesByCategory).map(([category, categoryServices]) => (
                        <div key={category}>
                          <h3 className="font-semibold text-md mb-2 text-nude-700">{category}</h3>
                          <div className="grid md:grid-cols-2 gap-2">
                            {categoryServices.map((service) => (
                              <div
                                key={service.id}
                                onClick={() => toggleServiceSelection(service.id)}
                                className={`p-3 border-2 rounded-lg cursor-pointer transition-all ${
                                  selectedServices.has(service.id)
                                    ? 'border-nude-600 bg-nude-50'
                                    : 'border-gray-200 hover:border-nude-300'
                                }`}
                              >
                                <div className="flex items-center space-x-2">
                                  <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 ${
                                    selectedServices.has(service.id)
                                      ? 'bg-nude-600 border-nude-600'
                                      : 'border-gray-300'
                                  }`}>
                                    {selectedServices.has(service.id) && (
                                      <Check className="w-3 h-3 text-white" />
                                    )}
                                  </div>
                                  <span className="text-sm font-medium">{service.name}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedServices.size > 0 && (
                    <p className="text-sm text-gray-600 mt-2">
                      {selectedServices.size} service{selectedServices.size > 1 ? 's' : ''} sélectionné{selectedServices.size > 1 ? 's' : ''}
                    </p>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="is_active"
                    checked={formData.is_active}
                    onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                    className="w-4 h-4 text-nude-600 rounded"
                  />
                  <label htmlFor="is_active" className="text-sm font-medium">
                    Collaborateur actif
                  </label>
                </div>

                <div className="flex space-x-4">
                  <Button 
                    type="submit" 
                    className="bg-gradient-to-r from-nude-600 to-warm-600"
                    disabled={selectedServices.size === 0}
                  >
                    {editingMember ? 'Mettre à jour' : 'Ajouter le collaborateur'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setShowForm(false)
                      setEditingMember(null)
                      setSelectedServices(new Set())
                    }}
                  >
                    Annuler
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Staff List */}
        {loading ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 border-4 border-nude-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Chargement...</p>
          </div>
        ) : staff.length === 0 ? (
          <Card>
            <CardContent className="text-center py-12">
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Plus className="w-8 h-8 text-gray-400" />
              </div>
              <h3 className="text-lg font-semibold mb-2">Aucun collaborateur</h3>
              <p className="text-gray-600 mb-6">
                Commencez par ajouter votre premier collaborateur
              </p>
              <Button
                onClick={() => setShowForm(true)}
                className="bg-gradient-to-r from-nude-600 to-warm-600"
              >
                <Plus className="w-4 h-4 mr-2" />
                Ajouter un collaborateur
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {staff.map((member) => (
              <Card key={member.id} className={!member.is_active ? 'opacity-60' : ''}>
                <CardContent className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg mb-1">
                        {member.first_name} {member.last_name}
                      </h3>
                      {member.title && <p className="text-sm text-nude-700 font-medium mb-1">{member.title}</p>}
                      <div className="space-y-1 text-sm text-gray-600">
                        <div className="flex items-center">
                          <Mail className="w-4 h-4 mr-2" />
                          {member.email}
                        </div>
                        <div className="flex items-center">
                          <Phone className="w-4 h-4 mr-2" />
                          {member.phone}
                        </div>
                      </div>
                    </div>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      member.is_active
                        ? 'bg-green-100 text-green-700'
                        : 'bg-gray-100 text-gray-700'
                    }`}>
                      {member.is_active ? 'Actif' : 'Inactif'}
                    </span>
                  </div>

                  <div className="mb-4">
                    <p className="text-xs font-medium text-gray-500 mb-1">Spécialités:</p>
                    <p className="text-sm text-gray-700">
                      {member.specialties.length > 0 
                        ? getServiceNames(member.specialties) 
                        : 'Aucune spécialité'}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={() => handleEdit(member)}
                      variant="outline"
                      size="sm"
                      className="flex-1"
                    >
                      <Edit className="w-4 h-4 mr-1" />
                      Modifier
                    </Button>
                    {linkedIds.has(member.id) && (
                      <span className="text-xs font-medium text-green-700 self-center">Compte créé</span>
                    )}
                    {linkedIds.has(member.id) && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={encaisseBusy === member.id}
                        onClick={async () => {
                          const allow = !encaisseIds.has(member.id)
                          setEncaisseBusy(member.id)
                          try {
                            const { data: { session } } = await supabase.auth.getSession()
                            const res = await fetch('/api/staff/encaisse', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
                              body: JSON.stringify({ staffMemberId: member.id, allow }),
                            })
                            const data = await res.json().catch(() => ({}))
                            if (!res.ok) throw new Error(data.error || 'Mise à jour impossible.')
                            setEncaisseIds((prev) => {
                              const next = new Set(prev)
                              if (allow) next.add(member.id)
                              else next.delete(member.id)
                              return next
                            })
                          } catch (e: any) {
                            alert(e.message)
                          } finally {
                            setEncaisseBusy(null)
                          }
                        }}
                      >
                        {encaisseIds.has(member.id) ? 'Encaissement autorisé ✓' : 'Autoriser l’encaissement'}
                      </Button>
                    )}
                    {offre !== 'solo' && !linkedIds.has(member.id) && (
                      <Button
                        onClick={() => {
                          setInvitesOpen(invitesOpen === member.id ? null : member.id)
                          setInviteEmail('')
                          setInvitePassword('')
                          setInviteError('')
                          setInviteResult(null)
                        }}
                        variant="outline"
                        size="sm"
                      >
                        Créer son compte
                      </Button>
                    )}
                    <Button
                      onClick={() => toggleActive(member)}
                      variant="outline"
                      size="sm"
                    >
                      {member.is_active ? 'Désactiver' : 'Activer'}
                    </Button>
                    <Button
                      onClick={() => handleDelete(member.id)}
                      variant="outline"
                      size="sm"
                      className="text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                  {invitesOpen === member.id && (
                    <div className="mt-3 p-3 rounded-lg bg-gray-50 space-y-2">
                      <p className="text-sm font-medium">Créer le compte de {member.first_name}</p>
                      <p className="text-xs text-gray-500">
                        Elle pourra se connecter tout de suite avec cet email et ce mot de passe.
                      </p>
                      <div className="grid gap-2">
                        <Input
                          type="email"
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="Email de l'employée"
                        />
                        <Input
                          type="password"
                          value={invitePassword}
                          onChange={(e) => setInvitePassword(e.target.value)}
                          placeholder="Mot de passe (8 caractères minimum)"
                        />
                        <Button
                          onClick={() => createAccount(member.id)}
                          disabled={inviteBusy || !inviteEmail.trim() || invitePassword.length < 8}
                          size="sm"
                        >
                          {inviteBusy ? '...' : 'Créer le compte'}
                        </Button>
                      </div>
                      {inviteError && <p className="text-sm text-red-600">{inviteError}</p>}
                      {inviteResult && (
                        <div className="space-y-2 rounded-lg bg-white p-3 border border-green-200">
                          <p className="text-sm text-green-700 font-medium">
                            Compte créé et lié à votre salon. Envoyez ces informations à {member.first_name} :
                          </p>
                          {[
                            { label: 'Lien de connexion', value: inviteResult.link },
                            { label: 'Email', value: inviteResult.email },
                            { label: 'Mot de passe', value: inviteResult.password },
                          ].map((item) => (
                            <div key={item.label} className="flex gap-2 items-center">
                              <span className="text-xs text-gray-500 w-32 shrink-0">{item.label}</span>
                              <Input readOnly value={item.value} onFocus={(e) => e.currentTarget.select()} />
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => navigator.clipboard?.writeText(item.value).catch(() => {})}
                              >
                                Copier
                              </Button>
                            </div>
                          ))}
                          <Button
                            size="sm"
                            className="w-full"
                            onClick={() =>
                              navigator.clipboard
                                ?.writeText(
                                  `Bonjour ${member.first_name}, voici tes accès Kalendo :\nLien : ${inviteResult.link}\nEmail : ${inviteResult.email}\nMot de passe : ${inviteResult.password}`
                                )
                                .catch(() => {})
                            }
                          >
                            Copier le message complet
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </ProSidebar>
  )
}
