import SiteFooter from '@/components/layout/SiteFooter'
import MainHeader from '@/components/layout/MainHeader'
import HeroSectionAlgeria from '@/components/home/HeroSectionAlgeria'
import CategoriesSectionAlgeria from '@/components/home/CategoriesSectionAlgeria'
import VillesSection from '@/components/home/VillesSection'
import HowItWorksSection from '@/components/home/HowItWorksSection'
import ProfessionalsSection from '@/components/home/ProfessionalsSection'
import TopRatedSalonsSection from '@/components/home/TopRatedSalonsSection'
import GuideTour from '@/components/guide/GuideTour'

export default function Home() {
  return (
    <main className="min-h-screen bg-white">
      <MainHeader />

      {/* Main Content */}
      <div className="pt-20">
        <HeroSectionAlgeria />
        <CategoriesSectionAlgeria />
        <VillesSection />
        <div id="how-it-works">
          <HowItWorksSection />
        </div>
        <div id="professionals">
          <ProfessionalsSection />
        </div>
        <TopRatedSalonsSection />
      </div>

      {/* Footer */}
      <SiteFooter />
      <GuideTour tour="accueil" />
    </main>
  )
}

