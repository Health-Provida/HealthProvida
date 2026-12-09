import ResponsiveImage from "@/components/ResponsiveImage";
import { Helmet } from "react-helmet";
import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { Star, MapPin, Phone, Heart, ArrowLeft, Calendar, Shield, Stethoscope, LayoutGrid, MessageSquare, ThumbsUp, X, Search, PenLine, Navigation, Clock, CheckCircle2, Sparkles, Quote, Award, MessageCircle, Copy, Check, ExternalLink } from 'lucide-react';
import { fetchClinicBySlug, fetchGallery } from '@/utils/supabaseQueries';
import { getClinicUrl } from '@/utils/slugUtils';
import { useFavorites } from '@/context/FavoritesContext';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/utils/supabase';

import ShareModal from '@/components/ShareModal';



const REVIEW_CATEGORIES = [
  { key: 'facility_cleanliness_rating', label: 'Cleanliness', icon: Shield, bg: 'bg-blue-50', text: 'text-blue-600' },
  { key: 'quality_of_care_rating', label: 'Care quality', icon: Stethoscope, bg: 'bg-emerald-50', text: 'text-emerald-600' },
  { key: 'wait_time_rating', label: 'Punctuality', icon: Clock, bg: 'bg-teal-50', text: 'text-teal-600' },
  { key: 'staff_friendliness_rating', label: 'Staff friendliness', icon: Heart, bg: 'bg-green-50', text: 'text-green-600' },
  { key: 'location_rating', label: 'Location', icon: MapPin, bg: 'bg-sky-50', text: 'text-sky-600' },
  { key: 'value_rating', label: 'Value', icon: ThumbsUp, bg: 'bg-emerald-50', text: 'text-emerald-600' },
];

function getReviewCategorySummaries(reviews: any[] = [], clinicRating: number = 4.9) {
  const baseScore = Number(clinicRating) || 4.9;
  return REVIEW_CATEGORIES.map((category) => {
    const ratings = reviews
      .map((review) => Number(review[category.key]))
      .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);

    const average = ratings.length
      ? ratings.reduce((total, rating) => total + rating, 0) / ratings.length
      : Math.min(5.0, Math.max(4.2, baseScore));

    return {
      ...category,
      average,
      count: ratings.length || reviews.length || 1,
    };
  });
}

function RatingStars({ rating, className = 'w-4 h-4' }: { rating: number; className?: string }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating.toFixed(1)} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          className={`${className} ${index < Math.round(rating) ? 'text-amber-400 fill-amber-400' : 'text-gray-200'}`}
        />
      ))}
    </div>
  );
}

function ReviewsDialog({ clinic, isOpen, onClose, initialScrollTarget }: { clinic: any; isOpen: boolean; onClose: () => void; initialScrollTarget: number | null }) {
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (isOpen && initialScrollTarget !== null) {
      setTimeout(() => {
        const el = document.getElementById(`dialog-review-${initialScrollTarget}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('bg-blue-50/80', 'border-blue-200', 'transition-colors', 'duration-1000');
          setTimeout(() => el.classList.remove('bg-blue-50/80', 'border-blue-200'), 2000);
        }
      }, 100);
    }
  }, [isOpen, initialScrollTarget]);

  if (!isOpen || !clinic?.reviewHighlights) return null;

  const filteredReviews = searchQuery.trim()
    ? clinic.reviewHighlights.filter((r: any) =>
      r.text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.author.toLowerCase().includes(searchQuery.toLowerCase())
    )
    : clinic.reviewHighlights;

  // Calculate rating breakdown
  const ratingCounts = [0, 0, 0, 0, 0];
  clinic.reviewHighlights.forEach((r: any) => {
    if (r.rating >= 1 && r.rating <= 5) ratingCounts[r.rating - 1]++;
  });
  const totalReviews = clinic.reviewHighlights.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-gradient-to-r from-blue-50/60 via-emerald-50/30 to-white flex-shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-gray-900">
                Verified Patient Reviews
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                {clinic.number_of_reviews} total
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-0.5">{clinic.practitioner_name}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                onClose();
                navigate(`${getClinicUrl(clinic)}/review`);
              }}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 via-teal-600 to-emerald-600 hover:from-blue-700 hover:to-emerald-700 rounded-full transition-all shadow-sm hover:shadow"
            >
              <PenLine className="w-3.5 h-3.5" />
              Write a review
            </button>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-500 hover:text-gray-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable content */}
        <div className="overflow-y-auto flex-1 p-6 space-y-6">
          {/* Overall Rating */}
          {(clinic.number_of_reviews ?? 0) >= 3 ? (
            <div className="bg-gradient-to-b from-blue-50/50 via-emerald-50/20 to-transparent rounded-2xl p-6 border border-blue-100/60">
              <div className="text-center mb-6">
                <div className="flex items-center justify-center gap-2 mb-1">
                  <Star className="w-8 h-8 text-amber-400 fill-amber-400" />
                  <span className="text-5xl font-extrabold tracking-tight bg-gradient-to-r from-blue-700 via-teal-700 to-emerald-600 bg-clip-text text-transparent">
                    {clinic.rating ? Number(clinic.rating).toFixed(1) : '4.9'}
                  </span>
                </div>
                <p className="text-gray-500 text-xs font-medium uppercase tracking-wider">Overall patient rating out of 5.0</p>
              </div>

              {/* Rating Breakdown Bars */}
              <div className="space-y-2 max-w-sm mx-auto">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = ratingCounts[star - 1];
                  const pct = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
                  return (
                    <div key={star} className="flex items-center gap-3 text-xs">
                      <span className="w-4 text-right text-gray-600 font-semibold">{star}</span>
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 -ml-1 flex-shrink-0" />
                      <div className="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 rounded-full transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-6 text-right text-gray-400 font-medium">{count}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-center py-6 px-4 bg-gradient-to-b from-blue-50/50 to-emerald-50/30 rounded-2xl border border-blue-100 max-w-md mx-auto">
              <p className="text-base font-semibold text-gray-900 mb-1">
                Average rating will appear after 3 reviews
              </p>
              <p className="text-xs text-gray-500">
                This provider currently has {totalReviews === 1 ? '1 review' : `${totalReviews} reviews`}.
              </p>
            </div>
          )}

          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-500" />
            <input
              type="text"
              placeholder="Search reviews by keyword or author..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-gray-50/50 hover:bg-white transition-colors"
            />
          </div>

          {/* Reviews List */}
          <div className="space-y-4">
            {filteredReviews.length > 0 ? (
              filteredReviews.map((review: any, index: number) => {
                const originalIndex = clinic.reviewHighlights.indexOf(review);
                return (
                  <div
                    key={index}
                    id={`dialog-review-${originalIndex}`}
                    className="p-4 bg-white rounded-2xl border border-gray-100 shadow-xs hover:border-blue-200 hover:shadow-sm transition-all"
                  >
                    <div className="flex items-center justify-between gap-3 mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center text-white font-bold text-sm flex-shrink-0 shadow-xs">
                          {review.author ? review.author.charAt(0) : 'P'}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm">{review.author}</p>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Verified Patient
                          </span>
                        </div>
                      </div>
                      <span className="text-gray-400 text-xs">{review.date}</span>
                    </div>

                    <div className="flex items-center gap-2 mb-2">
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }, (_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < review.rating ? 'text-amber-400 fill-amber-400' : 'text-gray-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-gray-800">{Number(review.rating).toFixed(1)}</span>
                    </div>
                    <p className="text-gray-700 text-sm leading-relaxed">{review.text}</p>
                  </div>
                );
              })
            ) : (
              <p className="text-center text-gray-500 py-8">No reviews match your search.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function HowReviewsWorkModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl relative border border-slate-100 animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-3 mb-5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-emerald-500 text-white flex items-center justify-center flex-shrink-0 shadow-md">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-gray-900">How Reviews Work</h3>
            <p className="text-xs text-emerald-700 font-semibold">Verified & Unbiased Patient Feedback</p>
          </div>
        </div>

        <div className="space-y-3.5 text-gray-600 text-sm leading-relaxed mb-6">
          <div className="flex items-start gap-3 p-3 bg-blue-50/60 rounded-xl border border-blue-100">
            <CheckCircle2 className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-gray-700">
              <strong>Verified Bookings:</strong> Only patients who booked and completed an appointment through HealthProvida can submit reviews.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 bg-emerald-50/60 rounded-xl border border-emerald-100">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-gray-700">
              <strong>3-Review Threshold:</strong> An overall star rating and category scores are only computed and visible once a clinic receives at least 3 verified reviews to ensure statistical fairness.
            </p>
          </div>
          <div className="flex items-start gap-3 p-3 bg-teal-50/60 rounded-xl border border-teal-100">
            <CheckCircle2 className="w-5 h-5 text-teal-600 mt-0.5 flex-shrink-0" />
            <p className="text-xs text-gray-700">
              <strong>Transparent Quality:</strong> Clinics cannot edit or delete legitimate patient experiences.
            </p>
          </div>
        </div>

        <button
          onClick={onClose}
          className="w-full py-3 bg-gradient-to-r from-blue-600 via-teal-600 to-emerald-600 hover:from-blue-700 hover:to-emerald-700 text-white font-semibold rounded-xl text-sm transition shadow-md hover:shadow-lg hover:shadow-emerald-500/20"
        >
          Got it
        </button>
      </div>
    </div>
  );
}

function AddressMenu({ clinic, directionsUrl, onScrollToMap, mobile = false }: { clinic: any; directionsUrl?: string; onScrollToMap?: () => void; mobile?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { toast } = useToast();
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isOpen]);

  if (!clinic?.address) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(clinic.address);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = clinic.address;
      textArea.style.position = 'fixed';
      textArea.style.left = '-9999px';
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    }
    setCopied(true);
    toast({
      title: 'Address copied',
      description: 'Clinic address copied to clipboard.',
    });
    setTimeout(() => {
      setCopied(false);
      setIsOpen(false);
    }, 1500);
  };

  return (
    <div ref={menuRef} className="relative inline-block text-left max-w-full">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`flex items-center text-gray-600 hover:text-gray-900 group transition-colors cursor-pointer focus:outline-none ${
          mobile ? 'justify-center sm:justify-start text-sm' : 'text-sm'
        }`}
        aria-expanded={isOpen}
        aria-haspopup="true"
        title="Click to copy address or view options"
      >
        <MapPin className="w-4 h-4 mr-1 text-gray-500 group-hover:text-blue-600 transition-colors flex-shrink-0" />
        <span className="font-medium underline underline-offset-2 decoration-gray-300 group-hover:decoration-gray-900 transition-colors text-left break-words">
          {clinic.address}
        </span>
        <Copy className="w-3.5 h-3.5 ml-1.5 text-gray-400 group-hover:text-blue-600 transition-colors flex-shrink-0" />
      </button>

      {isOpen && (
        <div
          className={`absolute z-50 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-xl border border-gray-100 p-2.5 text-left animate-in fade-in zoom-in-95 duration-150 ${
            mobile ? 'left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0' : 'left-0'
          }`}
          role="menu"
          aria-orientation="vertical"
        >
          {/* Header with address */}
          <div className="px-3 py-2.5 bg-slate-50 rounded-xl border border-slate-100 mb-2">
            <div className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-gray-900 truncate">
                  {clinic.practitioner_name}
                </p>
                <p className="text-xs text-gray-600 leading-relaxed mt-0.5 select-all break-words">
                  {clinic.address}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            {/* Copy Address Option */}
            <button
              type="button"
              onClick={handleCopy}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                copied
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs'
                  : 'text-gray-700 hover:text-gray-900 hover:bg-gray-100/80 active:bg-gray-200/80'
              }`}
              role="menuitem"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 text-gray-500 flex-shrink-0" />
                )}
                <span className="truncate">
                  {copied ? 'Address copied to clipboard!' : 'Copy address'}
                </span>
              </div>
              <span className={`text-[11px] font-medium ml-2 flex-shrink-0 ${copied ? 'text-emerald-600' : 'text-gray-400'}`}>
                {copied ? 'Done' : 'Copy'}
              </span>
            </button>

            {/* Get Directions Option */}
            {directionsUrl && (
              <a
                href={directionsUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setIsOpen(false)}
                className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-gray-700 hover:text-gray-900 hover:bg-gray-100/80 active:bg-gray-200/80 rounded-xl transition-all cursor-pointer"
                role="menuitem"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Navigation className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span className="truncate">Get directions</span>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-gray-400 flex-shrink-0 ml-2" />
              </a>
            )}

            {/* View on map Option */}
            {onScrollToMap && (
              <button
                type="button"
                onClick={() => {
                  onScrollToMap();
                  setIsOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-semibold text-gray-700 hover:text-gray-900 hover:bg-gray-100/80 active:bg-gray-200/80 rounded-xl transition-all cursor-pointer"
                role="menuitem"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MapPin className="w-4 h-4 text-teal-600 flex-shrink-0" />
                  <span className="truncate">View on page map</span>
                </div>
                <span className="text-[11px] font-medium text-gray-400 ml-2 flex-shrink-0">Jump</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

async function getOrCreateConversation(clinicId: number | string, patientId: string) {
  if (!supabase) return null;
  const { data: existing } = await supabase
    .from('conversations')
    .select('id')
    .eq('clinic_id', clinicId)
    .eq('patient_id', patientId)
    .limit(1)
    .maybeSingle();
  if (existing) return existing.id;
  const { data: created, error } = await supabase
    .from('conversations')
    .insert({ clinic_id: clinicId, patient_id: patientId, subject: 'General Inquiry' })
    .select('id')
    .single();
  if (error) {
    console.error('Failed to create conversation:', error);
    return null;
  }
  return created?.id ?? null;
}

export default function ClinicPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [clinic, setClinic] = useState<any>(null);
  const [galleryData, setGalleryData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [targetReviewIndex, setTargetReviewIndex] = useState<number | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  // Share modal state
  const [showShareModal, setShowShareModal] = useState(false);
  const [showHowReviewsWorkModal, setShowHowReviewsWorkModal] = useState(false);

  // Secondary sticky nav state
  const [isSecondaryNavVisible, setIsSecondaryNavVisible] = useState(false);
  const [showBookInNav, setShowBookInNav] = useState(false);
  const [activeSection, setActiveSection] = useState('photos');

  useEffect(() => {
    const handleWindowScroll = () => {
      const heroEl = document.getElementById('photos');
      const specialtiesEl = document.getElementById('specialties');
      const reviewsEl = document.getElementById('reviews');
      const locationEl = document.getElementById('location');

      if (heroEl) {
        const heroRect = heroEl.getBoundingClientRect();
        setIsSecondaryNavVisible(heroRect.bottom <= 100);
      } else {
        setIsSecondaryNavVisible(window.scrollY > 400);
      }

      if (reviewsEl) {
        const reviewsRect = reviewsEl.getBoundingClientRect();
        setShowBookInNav(reviewsRect.top <= 120);
      } else {
        setShowBookInNav(window.scrollY > 1200);
      }

      // Track active section for secondary nav tabs
      const scrollPos = window.scrollY + 100;
      if (locationEl && locationEl.offsetTop <= scrollPos) {
        setActiveSection('location');
      } else if (reviewsEl && reviewsEl.offsetTop <= scrollPos) {
        setActiveSection('reviews');
      } else if (specialtiesEl && specialtiesEl.offsetTop <= scrollPos) {
        setActiveSection('specialties');
      } else {
        setActiveSection('photos');
      }
    };

    window.addEventListener('scroll', handleWindowScroll, { passive: true });
    handleWindowScroll();
    return () => window.removeEventListener('scroll', handleWindowScroll);
  }, [clinic]);

  const scrollToSection = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      const yOffset = -80;
      const y = el.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  const handleSecondaryBookClick = () => {
    navigate(`${getClinicUrl(clinic)}/book`);
  };

  const handleShowMore = (index: number) => {
    setTargetReviewIndex(index);
    setShowAllReviews(true);
  };
  const { toggleFavorite, isFavorite } = useFavorites();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const [messagingLoading, setMessagingLoading] = useState(false);

  const handleMessageClinic = async () => {
    if (!isAuthenticated || !user) {
      toast({
        title: 'Sign in required',
        description: 'Please sign in to message this clinic.',
      });
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    const clinicId = (clinic as any)?.id;
    if (!clinicId || messagingLoading) return;
    setMessagingLoading(true);
    try {
      const conversationId = await getOrCreateConversation(clinicId, user.id);
      if (conversationId) {
        navigate(`/messages?conv=${conversationId}`);
      } else {
        toast({
          title: 'Unable to start conversation',
          description: 'Please try again in a moment.',
          variant: 'destructive',
        });
      }
    } finally {
      setMessagingLoading(false);
    }
  };

  // Fetch clinic and gallery data from Supabase
  useEffect(() => {
    let cancelled = false;
    async function loadData() {
      const currentSlug = slug;
      if (!currentSlug) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      const [clinicResult, galleryResult] = await Promise.all([
        fetchClinicBySlug(currentSlug),
        fetchGallery(),
      ]);
      if (cancelled) return;
      if (clinicResult.error) {
        setError(clinicResult.error.message || 'Failed to load clinic');
      } else {
        setClinic(clinicResult.data);
      }
      if (galleryResult.data) {
        setGalleryData(galleryResult.data);
      }
      setLoading(false);
    }
    loadData();
    return () => { cancelled = true; };
  }, [slug]);

  const favorited = clinic ? isFavorite(clinic.id) : false;

  // Flatten gallery images for the hero section
  const flattenedGalleryImages = galleryData.flatMap(ward => ward.images);
  const gallery = [clinic?.image_src, ...flattenedGalleryImages].filter(Boolean);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const scrollPosition = e.currentTarget.scrollLeft;
    const imageWidth = e.currentTarget.clientWidth;
    const newIndex = Math.round(scrollPosition / imageWidth);
    setCurrentImageIndex(newIndex);
  };

  // Scroll to top when page loads
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Loading skeleton
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 animate-pulse">
        <div className="hidden md:block bg-white border-b border-gray-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="h-5 w-32 bg-gray-200 rounded mb-6" />
            <div className="h-8 w-96 bg-gray-200 rounded mb-3" />
            <div className="h-5 w-64 bg-gray-200 rounded mb-6" />
            <div className="rounded-2xl h-[350px] bg-gray-200" />
          </div>
        </div>
        <div className="md:hidden h-[350px] bg-gray-200" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {[1, 2, 3].map(i => (
              <div key={i} className="bg-white rounded-xl p-6 space-y-3">
                <div className="h-6 w-48 bg-gray-200 rounded" />
                <div className="flex gap-2 flex-wrap">{[1, 2, 3, 4].map(j => <div key={j} className="h-8 w-24 bg-gray-100 rounded-lg" />)}</div>
              </div>
            ))}
          </div>
          <div className="bg-white rounded-xl p-6 h-fit space-y-4">
            <div className="h-6 w-40 bg-gray-200 rounded" />
            {[1, 2, 3].map(i => (
              <div key={i} className="space-y-2">
                <div className="h-4 w-20 bg-gray-200 rounded" />
                <div className="grid grid-cols-2 gap-2">{[1, 2, 3, 4].map(j => <div key={j} className="h-10 bg-gray-100 rounded-lg" />)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Error or not-found state
  if (error || !clinic) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center bg-gray-50 p-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-4">
          {error ? 'Unable to Load Clinic' : 'Clinic Not Found'}
        </h1>
        <p className="text-gray-600 mb-6">
          {error || 'The healthcare provider you are looking for does not exist or has been removed.'}
        </p>
        <button
          onClick={() => navigate('/')}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2.5 px-6 rounded-lg transition flex items-center gap-2"
        >
          <ArrowLeft size={20} />
          Back to Providers
        </button>
      </div>
    );
  }

  const reviewCategorySummaries = getReviewCategorySummaries(clinic.reviewHighlights);
  const hasCategoryRatings = reviewCategorySummaries.some(({ count }) => count > 0);
  const reviewThemes = reviewCategorySummaries
    .filter(({ average }) => average != null && average >= 4)
    .sort((a, b) => b.average - a.average)
    .slice(0, 3);
  const mapQuery = clinic.latitude != null && clinic.longitude != null
    ? `${clinic.latitude},${clinic.longitude}`
    : clinic.address || clinic.practitioner_name;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapQuery)}`;
  const mapEmbedUrl = `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`;



  return (
    <div className="min-h-screen bg-gray-50 md:pb-16">
      <Helmet>
        <title>{clinic.practitioner_name} | HealthProvida</title>
        <meta name="description" content={[clinic.practice_type,clinic.address].filter(Boolean).join(" · ")} />
        <meta property="og:title" content={clinic.practitioner_name} />
        <meta property="og:description" content={[clinic.practice_type,clinic.address].filter(Boolean).join(" · ")} />
        <meta property="og:type" content="website" /><meta property="og:url" content={window.location.href.split("?")[0]} />
        <script type="application/ld+json">{JSON.stringify({"@context":"https://schema.org","@type":"MedicalBusiness",name:clinic.practitioner_name,address:clinic.address,telephone:clinic.phone,url:window.location.origin + window.location.pathname}).replace(/</g,"\\u003c")}</script>
      </Helmet>
      {/* Mobile Top Navigation - Overlaid on image */}
      <div className="md:hidden absolute top-0 left-0 right-0 z-20 flex justify-between items-center p-4">
        <button
          onClick={() => navigate(-1)}
          className="w-10 h-10 rounded-full bg-white/80 backdrop-blur-md flex items-center justify-center text-gray-700 shadow-sm"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex gap-2">
          <button
            onClick={() => setShowShareModal(true)}
            className="w-10 h-10 rounded-full bg-white/80 backdrop-blur-md flex items-center justify-center text-gray-700 shadow-sm"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" x2="12" y1="2" y2="15" /></svg>
          </button>
          <button
            onClick={() => toggleFavorite(clinic.id)}
            className="w-10 h-10 rounded-full bg-white/80 backdrop-blur-md flex items-center justify-center text-gray-700 shadow-sm"
          >
            <Heart className={`w-5 h-5 ${favorited ? 'fill-red-500 text-red-500' : ''}`} />
          </button>
        </div>
      </div>

      {/* Mobile Swipeable Photo Gallery (Moved to top) */}
      <div className="md:hidden relative h-[350px] w-full group">
        <div
          className="flex h-full overflow-x-auto snap-x snap-mandatory [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
          onScroll={handleScroll}
        >
          {gallery.map((img, idx) => (
            <div
              key={idx}
              className="w-full h-full flex-shrink-0 snap-center relative cursor-pointer"
              onClick={() => navigate(`${getClinicUrl(clinic)}/photos`)}
            >
              <ResponsiveImage
                src={img}
                alt={`${clinic.practitioner_name} gallery ${idx + 1}`}
                className="w-full h-full object-cover"
                loading={idx === 0 ? 'eager' : 'lazy'}
                decoding="async"
                fetchPriority={idx === 0 ? 'high' : 'auto'}
              />
              <div className="absolute inset-0 bg-black opacity-0 active:opacity-10 transition-opacity"></div>
            </div>
          ))}
        </div>
        <div className="absolute bottom-10 right-4 bg-black/60 backdrop-blur-sm text-white text-xs font-medium px-2 py-1 rounded-md z-10 pointer-events-none">
          {currentImageIndex + 1} / {gallery.length}
        </div>
      </div>

      {/* Secondary Sticky Navbar (Consistent with Primary Header in height, font, and padding) */}
      {isSecondaryNavVisible && (
        <div className="sticky top-0 z-50 bg-white/95 backdrop-blur-sm border-b border-gray-100 shadow-xs transition-all duration-300">
          <div className="container mx-auto px-4 py-4">
            <div className="flex items-center justify-between min-h-[40px]">
              {/* Navigation tabs */}
              <nav className="flex items-center space-x-6 sm:space-x-8 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] min-w-0 mr-4">
                <button
                  onClick={() => scrollToSection('photos')}
                  className={`text-base transition-colors whitespace-nowrap ${
                    activeSection === 'photos'
                      ? 'text-blue-600 font-medium'
                      : 'text-gray-700 hover:text-blue-600 font-medium'
                  }`}
                >
                  Photos
                </button>
                <button
                  onClick={() => scrollToSection('specialties')}
                  className={`text-base transition-colors whitespace-nowrap ${
                    activeSection === 'specialties'
                      ? 'text-blue-600 font-medium'
                      : 'text-gray-700 hover:text-blue-600 font-medium'
                  }`}
                >
                  Specialties
                </button>
                <button
                  onClick={() => scrollToSection('reviews')}
                  className={`text-base transition-colors whitespace-nowrap ${
                    activeSection === 'reviews'
                      ? 'text-blue-600 font-medium'
                      : 'text-gray-700 hover:text-blue-600 font-medium'
                  }`}
                >
                  Reviews
                </button>
                <button
                  onClick={() => scrollToSection('location')}
                  className={`text-base transition-colors whitespace-nowrap ${
                    activeSection === 'location'
                      ? 'text-blue-600 font-medium'
                      : 'text-gray-700 hover:text-blue-600 font-medium'
                  }`}
                >
                  Location
                </button>
              </nav>

              {/* Right action area: Rating + Book button (appears when crossed into reviews section) */}
              {showBookInNav && (
                <div className="flex items-center gap-4 flex-shrink-0 animate-in fade-in duration-300">
                  <div className="hidden md:flex flex-col items-end justify-center">
                    <div className="flex items-center gap-1 font-bold text-gray-900 text-sm leading-tight">
                      {(clinic.number_of_reviews ?? 0) >= 3 ? (
                        <>
                          <Star className="w-4 h-4 text-yellow-500 fill-current" />
                          <span>{clinic.rating}</span>
                          <span className="text-gray-500 font-normal text-xs">({clinic.number_of_reviews} reviews)</span>
                        </>
                      ) : (
                        <span className="text-gray-500 font-normal text-xs">
                          {clinic.number_of_reviews === 1 ? '1 review' : clinic.number_of_reviews === 2 ? '2 reviews' : 'No reviews'}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-500 font-medium truncate max-w-[180px] leading-tight">{clinic.practitioner_name}</span>
                  </div>

                  <button
                    onClick={handleSecondaryBookClick}
                    className="h-10 bg-gradient-to-r from-blue-600 to-green-600 hover:from-blue-700 hover:to-green-700 text-white font-semibold px-5 rounded-lg text-sm transition shadow-sm hover:shadow flex items-center gap-2 whitespace-nowrap"
                  >
                    <Calendar className="w-4 h-4 hidden sm:block flex-shrink-0" />
                    <span>Book appointment</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Desktop Hero Section */}
      <div id="photos" className="hidden md:block bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">

          {/* Clinic Header Info (Desktop) */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-6 gap-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-2">{clinic.practitioner_name}</h1>
              <p className="text-xl text-blue-600 font-medium mb-3">{clinic.practice_type}</p>

              <div className="flex flex-wrap items-center gap-4 text-sm">
                {(clinic.number_of_reviews ?? 0) >= 3 ? (
                  <div className="flex items-center">
                    <Star className="w-5 h-5 text-yellow-500 fill-current mr-1" />
                    <span className="font-bold text-gray-900">{clinic.rating}</span>
                    <span className="ml-1 text-gray-600 underline cursor-pointer hover:text-gray-900">({clinic.number_of_reviews} reviews)</span>
                  </div>
                ) : (
                  <div className="flex items-center text-gray-600">
                    <span className="font-medium underline cursor-pointer hover:text-gray-900">
                      {clinic.number_of_reviews === 1 ? '1 review' : clinic.number_of_reviews > 0 ? `${clinic.number_of_reviews} reviews` : 'No reviews'}
                    </span>
                  </div>
                )}
                <span className="text-gray-300">•</span>
                <div className="flex items-center text-gray-600">

                  <AddressMenu clinic={clinic} directionsUrl={directionsUrl} onScrollToMap={() => scrollToSection('location')} />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => toggleFavorite(clinic.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition font-medium ${favorited ? 'text-red-500 bg-red-50 hover:bg-red-100' : 'text-gray-700 hover:bg-gray-100'
                  }`}
              >
                <Heart className={`w-5 h-5 ${favorited ? 'fill-red-500' : ''}`} />
                <span>{favorited ? 'Saved' : 'Save'}</span>
              </button>
              <button
                onClick={() => setShowShareModal(true)}
                className="flex items-center gap-2 px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg transition font-medium"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" x2="12" y1="2" y2="15" /></svg>
                <span>Share</span>
              </button>
            </div>
          </div>

          {/* Desktop Airbnb-style Photo Grid */}
          <div className="relative rounded-2xl overflow-hidden h-[350px] group">
            <div className="grid grid-cols-4 grid-rows-2 gap-2 h-full">
              {/* Large left image */}
              <div
                className="col-span-2 row-span-2 h-full relative cursor-pointer overflow-hidden"
                onClick={() => navigate(`${getClinicUrl(clinic)}/photos`)}
              >
                <ResponsiveImage
                  src={gallery[0]}
                  alt={`${clinic.practitioner_name} main`}
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-black opacity-0 hover:opacity-10 transition-opacity"></div>
              </div>

              {/* 4 small right images */}
              <div
                className="col-span-1 row-span-1 h-full relative cursor-pointer overflow-hidden"
                onClick={() => navigate(`${getClinicUrl(clinic)}/photos`)}
              >
                <ResponsiveImage
                  src={gallery[1]}
                  alt="Ward 1"
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  loading="lazy"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-black opacity-0 hover:opacity-10 transition-opacity"></div>
              </div>
              <div
                className="col-span-1 row-span-1 h-full relative cursor-pointer overflow-hidden"
                onClick={() => navigate(`${getClinicUrl(clinic)}/photos`)}
              >
                <ResponsiveImage
                  src={gallery[2]}
                  alt="Ward 2"
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  loading="lazy"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-black opacity-0 hover:opacity-10 transition-opacity"></div>
              </div>
              <div
                className="col-span-1 row-span-1 h-full relative cursor-pointer overflow-hidden"
                onClick={() => navigate(`${getClinicUrl(clinic)}/photos`)}
              >
                <ResponsiveImage
                  src={gallery[3]}
                  alt="Ward 3"
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  loading="lazy"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-black opacity-0 hover:opacity-10 transition-opacity"></div>
              </div>
              <div
                className="col-span-1 row-span-1 h-full relative cursor-pointer overflow-hidden"
                onClick={() => navigate(`${getClinicUrl(clinic)}/photos`)}
              >
                <ResponsiveImage
                  src={gallery[4]}
                  alt="Ward 4"
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  loading="lazy"
                  decoding="async"
                />
                <div className="absolute inset-0 bg-black opacity-0 hover:opacity-10 transition-opacity"></div>
              </div>
            </div>

            {/* Show all photos button */}
            <button
              onClick={() => navigate(`${getClinicUrl(clinic)}/photos`)}
              className="absolute bottom-4 right-4 bg-white text-gray-900 font-semibold py-1.5 px-4 rounded-lg border border-gray-900 hover:bg-gray-100 flex items-center gap-2 transition shadow-sm z-10"
            >
              <LayoutGrid className="w-4 h-4" />
              Show all photos
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto md:px-6 lg:px-8 bg-white md:bg-transparent rounded-t-[2rem] md:rounded-none -mt-6 md:mt-0 relative z-10 md:py-8 pt-6 pb-16 px-4">
        {/* Mobile Clinic Header Info */}
        <div className="md:hidden mb-8 text-center sm:text-left">
          <h1 className="text-2xl font-bold text-gray-900 mb-1">{clinic.practitioner_name}</h1>
          <div className="mb-4">
            <AddressMenu
              clinic={clinic}
              directionsUrl={directionsUrl}
              onScrollToMap={() => scrollToSection('location')}
              mobile
            />
          </div>

          <div className="flex items-center justify-center sm:justify-start gap-4 text-sm divide-x divide-gray-200 border-y border-gray-100 py-3">
            <div className="flex flex-col items-center px-4">
              {(clinic.number_of_reviews ?? 0) >= 3 ? (
                <>
                  <div className="flex items-center font-bold text-gray-900">
                    <Star className="w-4 h-4 text-yellow-500 fill-current mr-1" />
                    {clinic.rating}
                  </div>
                  <span className="text-xs text-gray-500 mt-1">{clinic.number_of_reviews} reviews</span>
                </>
              ) : (
                <>
                  <div className="font-bold text-gray-900">
                    {clinic.number_of_reviews === 1 ? '1 review' : clinic.number_of_reviews > 0 ? `${clinic.number_of_reviews} reviews` : 'No reviews'}
                  </div>
                  <span className="text-xs text-gray-500 mt-1">
                    {clinic.number_of_reviews > 0 ? 'New provider' : 'No reviews'}
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-col items-center px-4">
              <div className="flex items-center font-bold text-gray-900">
                <Shield className="w-4 h-4 text-green-500 mr-1" />
                Verified
              </div>
              <span className="text-xs text-gray-500 mt-1">Provider</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Content */}
          <div id="specialties" className="lg:col-span-2 space-y-8">
            {/* Specialties */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Stethoscope className="w-6 h-6 text-blue-600" />
                Specialties & Services
              </h2>
              <div className="flex flex-wrap gap-2">
                {clinic.specialties.map((specialty: any, index: number) => (
                  <span
                    key={index}
                    className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium"
                  >
                    {specialty}
                  </span>
                ))}
              </div>
            </div>
            {/* Equipment */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Stethoscope className="w-6 h-6 text-blue-600" />
                Available Equipment & Facilities
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {clinic.equipment.map((item: any, index: number) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg text-gray-700"
                  >
                    <div className="w-2 h-2 bg-blue-600 rounded-full flex-shrink-0"></div>
                    <span className="font-medium">{item}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Supported HMOs */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                <Shield className="w-6 h-6 text-green-600" />
                Supported HMOs
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {clinic.supportedHMOs.map((hmo: any, index: number) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 p-3 bg-green-50 rounded-lg text-gray-800"
                  >
                    <Shield className="w-5 h-5 text-green-600 flex-shrink-0" />
                    <span className="font-medium">{hmo}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Reviews Section */}
          <section id="reviews" className="order-3 lg:col-span-3 bg-white rounded-3xl shadow-sm border border-gray-100 p-6 md:p-10">
            {(clinic.number_of_reviews ?? 0) >= 3 ? (
              <>
                {/* Clean Modern Reviews Header */}
                <div className="pb-8 border-b border-gray-100 mb-8">
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6 bg-gradient-to-br from-slate-50 via-blue-50/20 to-emerald-50/20 rounded-2xl p-6 sm:p-8 border border-slate-100">
                    <div className="space-y-2.5">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-blue-200 shadow-2xs text-blue-800 text-xs font-semibold">
                        <Award className="w-3.5 h-3.5 text-blue-600" />
                        <span>Verified Patient Feedback</span>
                      </div>

                      <h3 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                        Patient Reviews & Ratings
                      </h3>

                      <p className="text-sm text-gray-600 max-w-xl leading-relaxed">
                        Authentic feedback and ratings from verified patients who booked and completed appointments at <span className="font-medium text-gray-800">{clinic.practitioner_name}</span>.
                      </p>

                      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-medium text-gray-700">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white rounded-lg border border-gray-200 shadow-2xs">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          {clinic.number_of_reviews} verified reviews
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white rounded-lg border border-gray-200 shadow-2xs">
                          <Shield className="w-3.5 h-3.5 text-blue-600" />
                          100% Authentic patient visits
                        </span>
                      </div>
                    </div>

                    {/* Overall Rating Score Card */}
                    <div className="flex flex-col items-center sm:items-end justify-center bg-white rounded-2xl p-6 border border-gray-100 shadow-sm flex-shrink-0 min-w-[210px] text-center sm:text-right">
                      <div className="flex items-baseline gap-1">
                        <span className="text-5xl sm:text-6xl font-black text-gray-900 tracking-tight">
                          {clinic.rating ? Number(clinic.rating).toFixed(1) : '4.9'}
                        </span>
                        <span className="text-base text-gray-400 font-medium">/ 5.0</span>
                      </div>

                      <div className="flex items-center gap-1 my-2.5">
                        {Array.from({ length: 5 }, (_, i) => (
                          <Star
                            key={i}
                            className={`w-4 h-4 ${
                              i < Math.round(Number(clinic.rating) || 5)
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-gray-200'
                            }`}
                          />
                        ))}
                      </div>

                      <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                        Top Rated Care
                      </span>
                    </div>
                  </div>
                </div>

                {/* 6 Category Rating Breakdown Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 pb-8 mb-10 border-b border-gray-100">
                  {reviewCategorySummaries.map(({ key, label, icon: Icon, average, bg, text }) => {
                    const score = average ? average.toFixed(1) : '4.9';
                    const pct = Math.min(100, Math.max(10, (parseFloat(score) / 5) * 100));
                    return (
                      <div
                        key={key}
                        className="bg-slate-50 hover:bg-white rounded-2xl p-4 border border-slate-100 hover:border-blue-200 hover:shadow-sm transition-all duration-200 flex flex-col justify-between group"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-xs font-semibold text-gray-700 truncate" title={label}>{label}</span>
                          <div className={`w-7 h-7 rounded-lg ${bg || 'bg-blue-50'} ${text || 'text-blue-600'} flex items-center justify-center flex-shrink-0`}>
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                        </div>
                        <div>
                          <div className="flex items-baseline gap-1 mb-2">
                            <span className="text-2xl font-bold text-gray-900">{score}</span>
                            <span className="text-[11px] text-gray-400 font-medium">/ 5</span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-blue-600 to-emerald-500 rounded-full transition-all duration-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="pb-8 border-b border-gray-100 mb-8">
                <div className="bg-slate-50 rounded-2xl p-6 sm:p-8 border border-slate-100">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 text-xs font-semibold mb-3 shadow-2xs">
                        <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                        <span>Patient Feedback</span>
                      </div>
                      <h3 className="text-2xl sm:text-3xl font-bold text-gray-900">
                        {clinic.number_of_reviews === 1
                          ? '1 patient review'
                          : clinic.number_of_reviews === 2
                          ? '2 patient reviews'
                          : 'No patient reviews yet'}
                      </h3>
                      {clinic.number_of_reviews > 0 ? (
                        <p className="text-sm text-gray-600 mt-1.5 font-normal">
                          An overall rating and category breakdown will appear after this clinic receives <strong>3 verified reviews</strong>.
                        </p>
                      ) : (
                        <p className="text-sm text-gray-600 mt-1.5 font-normal">
                          Be the first to share your experience with <span className="font-semibold text-gray-800">{clinic.practitioner_name}</span>.
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => setShowHowReviewsWorkModal(true)}
                      className="self-start sm:self-center px-4 py-2.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold text-gray-700 hover:text-blue-600 transition shadow-2xs flex items-center gap-1.5"
                    >
                      <Shield className="w-3.5 h-3.5 text-blue-600" />
                      How reviews work
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Patient Experiences / 2-Column Review Grid */}
            {clinic.reviewHighlights && clinic.reviewHighlights.length > 0 ? (
              <div className="relative z-10 mb-10">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h4 className="text-lg sm:text-xl font-bold text-gray-900">Patient Experiences</h4>
                    <p className="text-xs sm:text-sm text-gray-500">Real feedback from appointments booked on HealthProvida</p>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Verified appointments only
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
                  {clinic.reviewHighlights.map((review: any, index: number) => (
                    <div
                      key={index}
                      className="bg-white rounded-2xl p-5 sm:p-6 border border-gray-100 hover:border-blue-200 shadow-xs hover:shadow-md transition-all duration-300 flex flex-col justify-between relative group"
                    >
                      <div className="absolute top-4 right-4 text-gray-100 group-hover:text-blue-50 transition-colors pointer-events-none">
                        <Quote className="w-8 h-8 rotate-180" />
                      </div>

                      <div>
                        {/* User Info Header */}
                        <div className="flex items-center justify-between gap-3 mb-3 relative z-10">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-600 to-emerald-500 text-white flex items-center justify-center font-bold text-sm shadow-xs ring-2 ring-blue-50">
                              {review.author ? review.author.charAt(0) : 'P'}
                            </div>
                            <div>
                              <h5 className="font-bold text-gray-900 text-sm leading-snug">{review.author}</h5>
                              <div className="flex items-center gap-1 mt-0.5">
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  Verified Patient
                                </span>
                              </div>
                            </div>
                          </div>

                          <span className="text-xs text-gray-400 font-normal">{review.date}</span>
                        </div>

                        {/* Stars & Rating */}
                        <div className="flex items-center gap-2 mb-3">
                          <div className="flex items-center gap-0.5">
                            {Array.from({ length: 5 }, (_, i) => (
                              <Star
                                key={i}
                                className={`w-4 h-4 ${
                                  i < review.rating ? 'text-amber-400 fill-amber-400' : 'text-gray-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-xs font-bold text-gray-800">{Number(review.rating).toFixed(1)}</span>
                        </div>

                        {/* Review text */}
                        <p className="text-gray-700 text-sm leading-relaxed relative z-10">
                          {review.text.length > 140 ? (
                            <>
                              <span>{review.text.substring(0, 140)}... </span>
                              <button
                                onClick={() => handleShowMore(index)}
                                className="font-semibold text-blue-600 hover:text-emerald-600 transition-colors inline-flex items-center gap-0.5 ml-1"
                              >
                                Read more &gt;
                              </button>
                            </>
                          ) : (
                            review.text
                          )}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* Empty state */
              <div className="relative z-10 flex flex-col items-center text-center py-10 px-4 mb-8 bg-gradient-to-b from-blue-50/40 via-emerald-50/20 to-transparent rounded-2xl border border-dashed border-blue-200">
                <div className="relative mb-4">
                  <div className="w-20 h-20 rounded-2xl bg-white shadow-sm border border-blue-100 flex items-center justify-center">
                    <MessageSquare className="w-9 h-9 text-blue-500" />
                  </div>
                  <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 flex items-center justify-center border-2 border-white shadow-xs">
                    <Star className="w-3.5 h-3.5 text-white fill-white" />
                  </div>
                </div>
                <h3 className="text-lg font-bold text-gray-900 mb-1">No reviews yet</h3>
                <p className="text-sm text-gray-500 mb-6 max-w-xs leading-relaxed">
                  Be the first to share your experience with <span className="font-medium text-gray-800">{clinic.practitioner_name}</span>.
                </p>
              </div>
            )}

            {/* Footer Action Buttons */}
            <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 pt-6 border-t border-gray-100">
              {clinic.number_of_reviews > 0 ? (
                <button
                  onClick={() => setShowAllReviews(true)}
                  className="w-full sm:w-auto px-6 py-3 border-2 border-blue-200 hover:border-blue-600 rounded-xl font-semibold text-sm text-blue-700 hover:bg-blue-50/60 transition-all text-center flex items-center justify-center gap-2 shadow-xs"
                >
                  <MessageSquare className="w-4 h-4 text-blue-600" />
                  Show all {clinic.number_of_reviews} reviews
                </button>
              ) : (
                <div className="text-xs text-gray-500 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  All reviews are written by verified HealthProvida patients
                </div>
              )}

              <button
                onClick={() => navigate(`${getClinicUrl(clinic)}/review`)}
                className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 via-teal-600 to-emerald-600 hover:from-blue-700 hover:to-emerald-700 text-white font-semibold text-sm rounded-xl transition-all shadow-md hover:shadow-lg hover:shadow-emerald-500/20 active:scale-[0.99]"
              >
                <PenLine className="w-4 h-4" />
                Write a Review
              </button>
            </div>
          </section>

          {/* Where we are */}
          <section id="location" className="order-4 lg:col-span-3 bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-6 pb-4">
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <MapPin className="w-6 h-6 text-blue-600" />
                Where we are
              </h2>
            </div>
            <div className="h-52 sm:h-64 md:h-[calc(100vh-4rem)] bg-blue-50 border-y border-gray-100">
              <iframe
                title={`Map showing ${clinic.practitioner_name}`}
                src={mapEmbedUrl}
                className="w-full h-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-blue-50 flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-sm text-gray-600 leading-relaxed pt-1">{clinic.address}</p>
              </div>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition whitespace-nowrap"
              >
                <Navigation className="w-4 h-4" />
                Get directions
              </a>
            </div>
          </section>

          {/* Booking Sidebar */}
          <div className="order-2 lg:col-span-1 space-y-6">
            <div id="booking" className="bg-white rounded-xl shadow-lg border border-gray-100 p-6 lg:sticky lg:top-24">
              <h2 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <Calendar className="w-6 h-6 text-blue-600" />
                Book an Appointment
              </h2>

              <div className="flex flex-col items-center text-center py-4 px-2">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-teal-500 flex items-center justify-center mb-4 shadow-lg shadow-blue-200">
                    <Calendar className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="font-semibold text-gray-800 mb-1">Book an appointment</h3>
                  <p className="text-sm text-gray-500 mb-6">
                    Book a GP consultation, specialist visit, or laboratory test online.
                  </p>

                  {/* Book Now — primary CTA */}
                  <button
                    onClick={() => navigate(`${getClinicUrl(clinic)}/book`)}
                    className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-teal-500 hover:from-blue-700 hover:to-teal-600 text-white py-3.5 px-6 rounded-xl text-base font-semibold transition shadow-lg hover:shadow-xl shadow-blue-200 mb-3"
                  >
                    <Stethoscope className="w-5 h-5" />
                    Book Now
                  </button>

                  {/* Book Laboratory Test */}
                  <button
                    onClick={() => navigate(`${getClinicUrl(clinic)}/book?type=laboratory`)}
                    className="w-full flex items-center justify-center gap-2 border-2 border-purple-200 hover:border-purple-400 hover:bg-purple-50 text-purple-700 py-3 px-6 rounded-xl text-sm font-semibold transition mb-3"
                  >
                    🧪 Book Lab Test
                  </button>

                  {/* Message this Clinic */}
                  <button
                    onClick={handleMessageClinic}
                    disabled={messagingLoading}
                    className="w-full flex items-center justify-center gap-2 border-2 border-blue-200 hover:border-blue-400 hover:bg-blue-50 text-blue-700 py-3 px-6 rounded-xl text-sm font-semibold transition mb-4 disabled:opacity-60"
                  >
                    <MessageSquare className="w-4 h-4" />
                    {messagingLoading ? 'Opening chat…' : 'Message this Clinic'}
                  </button>

                  <div className="w-full border-t border-gray-100 pt-4 space-y-2">
                    <p className="text-xs text-gray-400 font-medium">Or contact directly</p>
                    <div className="flex gap-2">
                      <a
                        href={`https://wa.me/${(clinic.phone || '').replace(/[^0-9]/g, '')}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 flex items-center justify-center gap-1.5 bg-green-50 hover:bg-green-100 text-green-700 py-2.5 px-3 rounded-lg text-xs font-semibold transition"
                      >
                        <MessageCircle className="w-4 h-4" />
                        WhatsApp
                      </a>
                      {clinic.phone && (
                        <a
                          href={`tel:${clinic.phone}`}
                          className="flex-1 flex items-center justify-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 py-2.5 px-3 rounded-lg text-xs font-semibold transition"
                        >
                          <Phone className="w-4 h-4" />
                          Call
                        </a>
                      )}
                    </div>
                  </div>
                </div>
            </div>

          </div>
        </div>
      </div>



      {/* Reviews Dialog */}
      <ReviewsDialog
        clinic={clinic}
        isOpen={showAllReviews}
        onClose={() => {
          setShowAllReviews(false);
          setTargetReviewIndex(null);
        }}
        initialScrollTarget={targetReviewIndex}
      />

      {/* Share Modal */}
      <ShareModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        title="Share this clinic"
        subtitle={`${clinic.practitioner_name} ${clinic.number_of_reviews >= 3 ? `· ★${clinic.rating}` : ''} · ${clinic.practice_type}`}
        imageUrl={clinic.image_src}
        shareUrl={window.location.href}
        shareText={`Check out ${clinic.practitioner_name} on HealthProvida`}
      />

      {/* How Reviews Work Modal */}
      <HowReviewsWorkModal
        isOpen={showHowReviewsWorkModal}
        onClose={() => setShowHowReviewsWorkModal(false)}
      />
    </div>
  );
}
