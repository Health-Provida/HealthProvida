import React from 'react';
import { Helmet } from 'react-helmet';
import Hero from '@/components/Hero';
import SearchSection from '@/components/SearchSection';
import ClinicGrid from '@/components/ClinicGrid';
import MapSection from '@/components/MapSection';

const HomePage = () => {
  return (
    <>
      <Helmet>
        <title>HealthProvida - Find Quality Clinics Near You</title>
        <meta name="description" content="Discover and book appointments at the best medical clinics in your area. Compare ratings, services, and availability with HealthProvida." />
      <meta property="og:type" content="website" />
        <meta property="og:title" content="HealthProvida - Find Quality Clinics Near You" />
        <meta property="og:description" content="Discover and book appointments at the best medical clinics in your area. Compare ratings, services, and availability with HealthProvida." />
        <meta property="og:url" content={window.location.origin + window.location.pathname} />
      </Helmet>
      <Hero />
      {/* <SearchSection /> */}
      <div className="container mx-auto px-3 sm:px-4 py-4 sm:py-8">
        <div className="grid lg:grid-cols-3 gap-6 lg:gap-8">
          <div className="lg:col-span-2">
            <ClinicGrid />
          </div>
          <div className="lg:col-span-1">
            <MapSection />
          </div>
        </div>
      </div>
    </>
  );
};

export default HomePage;