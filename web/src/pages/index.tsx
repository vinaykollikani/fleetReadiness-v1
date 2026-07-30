import Head from 'next/head';
import Navbar from '@/components/public/Navbar';
import HeroSection from '@/components/public/HeroSection';
import LogosBar from '@/components/public/LogosBar';
import BentoGrid from '@/components/public/BentoGrid';
import HowItWorks from '@/components/public/HowItWorks';
import Testimonials from '@/components/public/Testimonials';
import Stats from '@/components/public/Stats';
import FinalCTA from '@/components/public/FinalCTA';
import Footer from '@/components/public/Footer';

/**
 * "Precision Dark" homepage. Composes its own chrome rather than using PublicLayout,
 * which carries the light theme for /about, /contact, /privacy, /terms, and /signup.
 */
export default function HomePage() {
  return (
    <>
      <Head>
        <title>Fleet Readiness — The maintenance layer for serious fleet operations</title>
        <meta
          name="description"
          content="Replace spreadsheets, WhatsApp threads, and guesswork with a single platform. From defect to resolution — tracked, audited, and done."
        />
        <meta name="theme-color" content="#000000" />
      </Head>

      <div className="min-h-screen bg-black antialiased">
        <Navbar />
        <main>
          <HeroSection />
          <LogosBar />
          <BentoGrid />
          <HowItWorks />
          <Testimonials />
          <Stats />
          <FinalCTA />
        </main>
        <Footer />
      </div>
    </>
  );
}
