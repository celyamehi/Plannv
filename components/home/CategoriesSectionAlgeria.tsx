"use client"

import { motion } from "framer-motion"
import Link from "next/link"
import Image from "next/image"
import { ArrowRight } from "lucide-react"

const categories = [
  {
    name: "Institut de beauté",
    description: "Soin visage, épilation, maquillage & bien-être...",
    image: "/images/categories/institut.jpg",
    href: "/search?category=institut"
  },
  {
    name: "Manucure & Pédicure",
    description: "Pose vernis, faux ongles, nail art, soins mains & pieds...",
    image: "/images/categories/manucure.jpg",
    href: "/search?category=manucure"
  },
  {
    name: "Spa",
    description: "Massage relaxant, hammam traditionnel, détente...",
    image: "/images/categories/spa.jpg",
    href: "/search?category=spa"
  },
  {
    name: "Barbier",
    description: "Taille de barbe, coupe homme, traçage & soins...",
    image: "/images/categories/barbier.jpg",
    href: "/search?category=barbier"
  },
  {
    name: "Médecine esthétique",
    description: "Injections, PRP, peeling médical, laser, mésothérapie...",
    image: "/images/categories/medecine-esthetique.jpg",
    href: "/search?category=medecine_esthetique"
  }
]

export default function CategoriesSectionAlgeria() {
  return (
    <section className="py-20 bg-white">
      <div className="container mx-auto px-4 max-w-7xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-14"
        >
          <span className="text-nude-700 font-semibold text-sm uppercase tracking-wider mb-2 block">
            Prestations & Soins
          </span>
          <h2 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-4 tracking-tight">
            Trouvez votre établissement beauté
          </h2>
          <p className="text-base sm:text-lg text-gray-600 max-w-2xl mx-auto">
            Choisissez une catégorie et trouvez un professionnel près de chez vous
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-5">
          {categories.map((category, index) => {
            return (
              <motion.div
                key={category.name}
                initial={{ opacity: 0, y: 25 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1, duration: 0.5 }}
                className="h-full"
              >
                <Link href={category.href} className="block h-full group focus:outline-none">
                  {/* Card Container with explicit background and isolation */}
                  <div className="relative h-[380px] sm:h-[420px] rounded-3xl overflow-hidden border border-gray-100 shadow-md group-hover:shadow-2xl group-hover:border-nude-300 transition-all duration-500 bg-gray-900 isolate">
                    
                    {/* Layer 0: Background Image (NO negative z-index) */}
                    <div className="absolute inset-0 z-0 overflow-hidden">
                      <Image
                        src={category.image}
                        alt={category.name}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                        className="object-cover object-center group-hover:scale-110 transition-transform duration-700 ease-out"
                        priority={true}
                        unoptimized
                      />
                    </div>

                    {/* Layer 1: Dark gradient overlay on top of image */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20 z-10 group-hover:from-black/95 transition-colors duration-500 pointer-events-none" />
                    

                    {/* Layer 3: Foreground Interactive Content */}
                    <div className="relative z-20 flex flex-col justify-between h-full p-6">
                      <div />

                      {/* Bottom Content & Explorer Button on Hover */}
                      <div className="pt-4 flex flex-col justify-end">
                        <h3 className="text-2xl font-bold text-white mb-2 tracking-tight group-hover:text-nude-200 transition-colors">
                          {category.name}
                        </h3>
                        
                        <p className="text-white/85 text-sm leading-snug mb-4 line-clamp-2 font-normal">
                          {category.description}
                        </p>

                        {/* Explorer button that reveals on hover */}
                        <div className="overflow-hidden">
                          <div className="w-full py-3 px-5 rounded-2xl bg-white text-gray-900 font-bold text-sm flex items-center justify-center gap-2 shadow-xl transform translate-y-1 sm:translate-y-3 opacity-95 sm:opacity-0 group-hover:translate-y-0 group-hover:opacity-100 group-hover:bg-nude-50 transition-all duration-300">
                            <span>Explorer</span>
                            <ArrowRight className="w-4 h-4 text-nude-700 group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
