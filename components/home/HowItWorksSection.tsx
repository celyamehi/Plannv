"use client"

import { motion } from "framer-motion"
import { Search, Calendar, Phone, CreditCard } from "lucide-react"

const steps = [
  {
    number: "01",
    icon: Search,
    title: "Je cherche",
    description: "Recherchez une prestation ou un salon près de chez vous",
    color: "text-nude-600",
    bg: "bg-nude-100"
  },
  {
    number: "02",
    icon: Calendar,
    title: "Je choisis mon créneau",
    description: "Sélectionnez la date et l'heure qui vous conviennent",
    color: "text-warm-600",
    bg: "bg-warm-100"
  },
  {
    number: "03",
    icon: Phone,
    title: "Je confirme",
    description: "Confirmez avec votre numéro de téléphone",
    color: "text-blue-600",
    bg: "bg-blue-100"
  },
  {
    number: "04",
    icon: CreditCard,
    title: "Je paie sur place",
    description: "Le salon confirme votre rendez-vous et vous payez sur place",
    color: "text-green-600",
    bg: "bg-green-100"
  }
]

export default function HowItWorksSection() {
  return (
    <section className="py-24 bg-white border-t border-gray-100">
      <div className="container mx-auto px-4 max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-14"
        >
          <p className="text-sm font-semibold uppercase tracking-wider text-nude-700 mb-3">Simple et rapide</p>
          <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-4 tracking-tight">
            Comment ça marche ?
          </h2>
          <p className="text-base sm:text-lg text-gray-600 max-w-2xl mx-auto">
            Quatre étapes, sans frais de réservation.
          </p>
        </motion.div>

        <ol className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((step) => (
            <li key={step.number} className="bg-white p-6 rounded-2xl border border-gray-200">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-xl bg-nude-100 flex items-center justify-center">
                  <step.icon className="w-5 h-5 text-nude-700" />
                </div>
                <span className="text-sm font-semibold text-gray-400">Étape {Number(step.number)}</span>
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-1.5">{step.title}</h3>
              <p className="text-gray-600 leading-relaxed text-sm">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
