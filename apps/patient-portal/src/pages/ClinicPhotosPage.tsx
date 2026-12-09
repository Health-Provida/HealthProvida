import ResponsiveImage from "@/components/ResponsiveImage";
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Share, Heart, X, ChevronLeft, ChevronRight, Copy } from 'lucide-react';
import { useClinics } from '@/context/ClinicsContext';
import { fetchGallery } from '@/utils/supabaseQueries';
import { commonGallery } from '@/components/ClinicGrid';
import ShareModal from '@/components/ShareModal';

interface GallerySection {
  id: string;
  title: string;
  description?: string;
  images: string[];
}

export default function ClinicPhotosPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { clinics } = useClinics();
  const [galleryData, setGalleryData] = useState<GallerySection[]>([]);
  const [galleryLoading, setGalleryLoading] = useState(true);
  const [activeSection, setActiveSection] = useState('');
  const [viewerOpen, setViewerOpen] = useState(false);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [showShareModal, setShowShareModal] = useState(false);

  // Swipe state (touch)
  const [touchStart, setTouchStart] = useState<number | null>(null);
  const [touchEnd, setTouchEnd] = useState<number | null>(null);
  const minSwipeDistance = 50;

  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEndHandler = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    if (distance > minSwipeDistance) handleNextImage();
    if (distance < -minSwipeDistance) handlePrevImage();
  };

  // Swipe state (mouse drag)
  const [mouseStart, setMouseStart] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    setMouseStart(e.clientX);
    setIsDragging(true);
  };

  const onMouseUp = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging || mouseStart === null) return;
    const distance = mouseStart - e.clientX;
    if (distance > minSwipeDistance) handleNextImage();
    else if (distance < -minSwipeDistance) handlePrevImage();
    setMouseStart(null);
    setIsDragging(false);
  };

  const onMouseLeave = () => {
    setMouseStart(null);
    setIsDragging(false);
  };

  const clinic = clinics.find(c => c.slug === slug) || clinics.find(c => String(c.id) === slug);

  // Derive allImages from fetched gallery data
  const allImages = galleryData.flatMap(ward =>
    ward.images.map(img => ({ url: img, room: ward.title }))
  );

  // Fetch gallery data from Supabase
  useEffect(() => {
    let cancelled = false;
    async function loadGallery() {
      setGalleryLoading(true);
      const { data } = await fetchGallery();
      if (cancelled) return;
      if (data && data.length > 0) {
        // Filter to only wards that have at least one image
        const withImages = data.filter((w: any) => w.images && w.images.length > 0);
        const galleryToUse = withImages.length > 0 ? withImages : commonGallery;
        setGalleryData(galleryToUse);
        setActiveSection(galleryToUse[0].id);
      } else {
        setGalleryData(commonGallery);
        setActiveSection(commonGallery[0].id);
      }
      setGalleryLoading(false);
    }
    loadGallery();
    return () => { cancelled = true; };
  }, []);

  // Create refs for each section to handle scrolling
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // Ref for the active category thumbnail to scroll it into view
  const categoryNavRef = useRef<HTMLDivElement | null>(null);
  const categoryBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!viewerOpen) return;
      if (e.key === 'Escape') setViewerOpen(false);
      if (e.key === 'ArrowLeft') handlePrevImage();
      if (e.key === 'ArrowRight') handleNextImage();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewerOpen, currentImageIndex]);

  const handlePrevImage = () => {
    setCurrentImageIndex(prev => (prev > 0 ? prev - 1 : allImages.length - 1));
  };

  const handleNextImage = () => {
    setCurrentImageIndex(prev => (prev < allImages.length - 1 ? prev + 1 : 0));
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(allImages[currentImageIndex].url);
    // Silent copy
  };

  const handleImageClick = (imgSrc: string) => {
    const index = allImages.findIndex(img => img.url === imgSrc);
    if (index !== -1) {
      setCurrentImageIndex(index);
      setViewerOpen(true);
    }
  };

  // Intersection Observer to detect which section is currently in view
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        });
      },
      { rootMargin: '-20% 0px -60% 0px', threshold: 0.1 }
    );

    Object.values(sectionRefs.current).forEach((ref) => {
      if (ref) observer.observe(ref);
    });

    return () => observer.disconnect();
  }, [galleryData]);

  // Auto-scroll category nav to keep active thumbnail visible
  useEffect(() => {
    const activeBtn = categoryBtnRefs.current[activeSection];
    const nav = categoryNavRef.current;
    if (activeBtn && nav) {
      const navRect = nav.getBoundingClientRect();
      const btnRect = activeBtn.getBoundingClientRect();
      const scrollLeft = activeBtn.offsetLeft - navRect.width / 2 + btnRect.width / 2;
      nav.scrollTo({ left: scrollLeft, behavior: 'smooth' });
    }
  }, [activeSection]);

  if (galleryLoading) {
    return (
      <div className="min-h-screen bg-white animate-pulse">
        <div className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
          <div className="px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-center">
            <div className="h-5 w-24 bg-gray-200 rounded" />
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-8 space-y-12">
          {[1, 2, 3].map(i => (
            <div key={i} className="space-y-4">
              <div className="h-8 w-48 bg-gray-200 rounded" />
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 aspect-[16/10] bg-gray-200 rounded-xl" />
                <div className="aspect-square bg-gray-200 rounded-xl" />
                <div className="aspect-square bg-gray-200 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-4">Clinic Not Found</h1>
        <button
          onClick={() => navigate('/services')}
          className="text-blue-600 hover:text-blue-800 flex items-center gap-2 font-medium"
        >
          <ArrowLeft size={20} />
          Back to Providers
        </button>
      </div>
    );
  }

  const scrollToSection = (sectionId: string) => {
    const element = document.getElementById(sectionId);
    if (element) {
      // const headerOffset = window.innerWidth < 640 ? 110 : 140;
      const headerOffset = window.innerWidth < 640 ? 70 : 100;
      const elementPosition = element.getBoundingClientRect().top;
      const offsetPosition = elementPosition + window.pageYOffset - headerOffset;

      window.scrollTo({
        top: offsetPosition,
        behavior: "smooth"
      });
      setActiveSection(sectionId);
    }
  };

  return (
    <div className="min-h-screen bg-white sm:bg-gray-50 pb-20">
      {/* Top Main Header */}
      <div className="sticky top-0 z-50 bg-white border-b border-gray-200 shadow-sm">
        <div className="px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center">
          <div className="flex items-center flex-1 gap-3 sm:gap-4">
            <button
              onClick={() => navigate(-1)}
              className="p-2 hover:bg-gray-100 rounded-full transition text-gray-700"
              aria-label="Go back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg flex-1 grow text-center font-semibold sm:font-bold text-gray-900 truncate">
              Photo tour
            </h1>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={() => setShowShareModal(true)}
              className="p-2 hover:bg-gray-100 rounded-full transition text-gray-700"
              title="Share"
            >
              <Share className="w-5 h-5" />
            </button>
            <button className="p-2 hover:bg-gray-100 rounded-full transition text-gray-700" title="Save">
              <Heart className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Category Navigation — horizontal scroll on mobile, centered on desktop */}
      <div className="bg-white border-b border-gray-200 overflow-x-auto hide-scrollbar" ref={categoryNavRef}
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        <div className="px-3 sm:px-6 lg:px-8 flex items-start gap-3 sm:gap-6 py-3 sm:py-4 sm:justify-center w-max sm:w-auto sm:mx-auto">
          {galleryData.map((ward) => (
            <button
              key={ward.id}
              ref={(el) => { categoryBtnRefs.current[ward.id] = el; }}
              onClick={() => scrollToSection(ward.id)}
              className="flex flex-col items-center gap-1.5 sm:gap-2 min-w-0 transition flex-shrink-0"
            >
              <div className={`w-16 h-16 sm:w-32 sm:h-32 rounded-[1rem] sm:rounded-xl overflow-hidden transition-all ${activeSection === ward.id
                  ? 'border-2 border-gray-900'
                  : 'border-2 border-transparent'
                }`}>
                <ResponsiveImage
                  src={ward.images[0]}
                  alt={ward.title}
                  className="w-full h-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              </div>
              <span className={`text-[11px] sm:text-xs font-medium sm:font-semibold text-center leading-tight max-w-[72px] sm:max-w-none transition-colors ${activeSection === ward.id ? 'text-gray-900' : 'text-gray-500'
                }`}>
                {ward.title}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Content Area */}
      <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-10 sm:space-y-16">
        {galleryData.map((ward) => (
          <div
            key={ward.id}
            id={ward.id}
            ref={(el) => { sectionRefs.current[ward.id] = el; }}
            className="scroll-mt-32 sm:scroll-mt-40"
          >
            {/* Mobile: stacked layout. Desktop: side-by-side */}
            <div className="flex flex-col md:flex-row gap-4 sm:gap-8">
              {/* Title & Description */}
              <div className="md:w-1/3 flex-shrink-0">
                <div className="md:sticky md:top-24">
                  <h2 className="text-2xl sm:text-4xl font-bold text-gray-900 mb-1 sm:mb-3">{ward.title}</h2>
                  <p className="text-gray-600 leading-relaxed text-sm hidden sm:block">
                    {ward.description}
                  </p>
                </div>
              </div>

              {/* Photo Grid */}
              <div className="md:w-2/3 flex-1">
                <div className="grid grid-cols-2 sm:grid-cols-2 gap-2 sm:gap-4">
                  {ward.images.map((imgSrc, index) => (
                    <div
                      key={index}
                      onClick={() => handleImageClick(imgSrc)}
                      className={`rounded-xl sm:rounded-2xl overflow-hidden cursor-pointer group ${index === 0 ? 'col-span-2 aspect-[16/10] sm:aspect-[16/9]' : 'aspect-square'
                        }`}
                    >
                      <ResponsiveImage
                        src={imgSrc}
                        alt={`${ward.title} - Photo ${index + 1}`}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Viewer Overlay */}
      {viewerOpen && (
        <div className="fixed inset-0 z-[100] bg-white flex flex-col animate-in fade-in duration-200">
          {/* Top Bar */}
          <div className="flex items-center justify-between p-4 border-b border-gray-100 flex-shrink-0">
            <button onClick={handleCopyLink} className="p-2 hover:bg-gray-100 rounded-full transition text-gray-700 invisible" title="Copy Link">
              <Copy className="w-5 h-5" />
            </button>
            <div className="text-center">
              <h3 className="font-bold text-gray-900 text-lg leading-tight">{allImages[currentImageIndex].room}</h3>
              <p className="text-sm text-gray-500">{currentImageIndex + 1} of {allImages.length}</p>
            </div>
            <button onClick={() => setViewerOpen(false)} className="p-2 hover:bg-gray-100 rounded-full transition text-gray-700">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Main Viewer Area */}
          <div
            className={`flex-1 relative flex items-center justify-center overflow-hidden bg-white sm:bg-gray-50/50 p-4 sm:p-0 select-none${isDragging ? ' cursor-grabbing' : ' cursor-grab'}`}
            onTouchStart={onTouchStart}
            onTouchMove={onTouchMove}
            onTouchEnd={onTouchEndHandler}
            onMouseDown={onMouseDown}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseLeave}
          >
            {/* Desktop Navigation */}
            <button
              onClick={(e) => { e.stopPropagation(); handlePrevImage(); }}
              className="hidden sm:flex absolute left-4 lg:left-8 z-10 w-12 h-12 bg-white rounded-full items-center justify-center shadow-lg border border-gray-100 hover:bg-gray-50 transition"
            >
              <ChevronLeft className="w-6 h-6 text-gray-900" />
            </button>

            <ResponsiveImage
              src={allImages[currentImageIndex].url}
              alt={allImages[currentImageIndex].room}
              className="max-h-[80vh] max-w-[90vw] sm:max-h-[85vh] sm:max-w-[85vw] object-contain rounded-2xl shadow-2xl"
              draggable="false"
            />

            <button
              onClick={(e) => { e.stopPropagation(); handleNextImage(); }}
              className="hidden sm:flex absolute right-4 lg:right-8 z-10 w-12 h-12 bg-white rounded-full items-center justify-center shadow-lg border border-gray-100 hover:bg-gray-50 transition"
            >
              <ChevronRight className="w-6 h-6 text-gray-900" />
            </button>
          </div>
        </div>
      )}

      {/* Share Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title="Share this clinic"
        subtitle={clinic ? `${clinic.practitioner_name} · ★${clinic.rating} · ${clinic.practice_type}` : 'HealthProvida Clinic Photos'}
        imageUrl={clinic?.image_src}
        shareUrl={typeof window !== 'undefined' ? window.location.href : ''}
        shareText={clinic ? `Check out ${clinic.practitioner_name} on HealthProvida` : 'Check out this clinic on HealthProvida'}
      />
    </div>
  );
}
