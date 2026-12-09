import ResponsiveImage from "@/components/ResponsiveImage";
/**
 * Task 3.6 — Lab Onboarding / Registration Flow
 *
 * Multi-step registration wizard for new diagnostic laboratories
 * to join the HealthProvida network.
 *
 * Steps:
 *  1. Lab Organisation Details (name, reg number, primary contact)
 *  2. Branch Addresses + Operating Hours
 *  3. Test Catalog Setup
 *  4. Review & Submit
 */

import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mail, MapPin, Phone, User, CheckCircle, ArrowRight, ArrowLeft,
  Microscope, FlaskConical, Clock, Plus, Trash2,
  Home, Lock, Beaker, FileText,
} from 'lucide-react';
import { supabase } from '@/utils/supabase';
import AddressAutocomplete from '@/components/AddressAutocomplete';
import { runAntiSpamChecks, createTimestampTracker, HONEYPOT_FIELD_NAME, HONEYPOT_STYLES } from '@/utils/antiSpam';
import logo from '@/components/ui/logo.png';

// ─── Constants ─────────────────────────────────────────────────────
const STEPS = [
  { id: 1, label: 'Lab Info', icon: FlaskConical },
  { id: 2, label: 'Branches', icon: MapPin },
  { id: 3, label: 'Test Catalog', icon: Beaker },
  { id: 4, label: 'Review', icon: FileText },
];

const daysOfWeek = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const commonTests = [
  "Complete Blood Count (CBC)", "Basic Metabolic Panel", "Comprehensive Metabolic Panel",
  "Lipid Panel", "Liver Function Test", "Thyroid Function Test", "Urinalysis",
  "Blood Glucose (Fasting)", "HbA1c", "HIV Screening", "Hepatitis B Surface Antigen",
  "Hepatitis C Antibody", "Malaria Parasite Test", "Widal Test", "Blood Culture",
  "Urine Culture", "Genotype / Electrophoresis", "Pregnancy Test (hCG)",
  "Prostate Specific Antigen (PSA)", "Stool Analysis", "Semen Analysis",
  "Pap Smear", "ESR (Erythrocyte Sedimentation Rate)", "Coagulation Panel",
];

const testCategories = [
  "Haematology", "Clinical Chemistry", "Microbiology", "Immunology / Serology",
  "Histopathology", "Cytology", "Molecular Biology / PCR", "Parasitology",
  "Toxicology", "Blood Banking", "Urinalysis / Body Fluids",
];

// ─── Component ────────────────────────────────────────────────────
export default function JoinLabPage() {
  const [currentStep, setCurrentStep] = useState(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState(1);
  const [direction, setDirection] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{ type: string; message: string } | null>(null);

  const [formData, setFormData] = useState({
    // Step 1 — Lab Info
    labName: '',
    registrationNumber: '',
    labType: '',
    contactPersonName: '',
    email: '',
    phone: '',
    website: '',

    // Step 2 — Branches
    branches: [
      {
        name: 'Main Branch',
        address: '',
        latitude: null as number | null,
        longitude: null as number | null,
        city: '',
        state: '',
        phone: '',
        operatingHours: daysOfWeek.map(day => ({
          day,
          isOpen: day !== 'Sunday',
          openTime: '08:00',
          closeTime: '17:00',
        })),
      },
    ],

    // Step 3 — Test Catalog
    selectedTests: [] as string[],
    selectedCategories: [] as string[],
    customTests: [] as { name: string; category: string; price: string }[],
    homeCollectionAvailable: false,
    turnaroundTime: '24',
  });

  const [honeypot, setHoneypot] = useState('');
  const timestampTracker = useMemo(() => createTimestampTracker(), []);

  useEffect(() => { timestampTracker.getLoadTime(); }, [timestampTracker]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentStep]);

  // ─── Form helpers ─────────────────────────────────────────────
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const toggleTest = (test: string) => {
    setFormData(prev => ({
      ...prev,
      selectedTests: prev.selectedTests.includes(test)
        ? prev.selectedTests.filter(t => t !== test)
        : [...prev.selectedTests, test],
    }));
  };

  const toggleCategory = (cat: string) => {
    setFormData(prev => ({
      ...prev,
      selectedCategories: prev.selectedCategories.includes(cat)
        ? prev.selectedCategories.filter(c => c !== cat)
        : [...prev.selectedCategories, cat],
    }));
  };

  const addBranch = () => {
    setFormData(prev => ({
      ...prev,
      branches: [
        ...prev.branches,
        {
          name: `Branch ${prev.branches.length + 1}`,
          address: '',
          latitude: null,
          longitude: null,
          city: '',
          state: '',
          phone: '',
          operatingHours: daysOfWeek.map(day => ({
            day,
            isOpen: day !== 'Sunday',
            openTime: '08:00',
            closeTime: '17:00',
          })),
        },
      ],
    }));
  };

  const removeBranch = (index: number) => {
    if (formData.branches.length <= 1) return;
    setFormData(prev => ({
      ...prev,
      branches: prev.branches.filter((_, i) => i !== index),
    }));
  };

  const updateBranch = (index: number, field: string, value: any) => {
    setFormData(prev => {
      const updated = [...prev.branches];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, branches: updated };
    });
  };

  const updateBranchHours = (branchIdx: number, hourIdx: number, field: string, value: any) => {
    setFormData(prev => {
      const branches = [...prev.branches];
      const hours = [...branches[branchIdx].operatingHours];
      hours[hourIdx] = { ...hours[hourIdx], [field]: value };
      branches[branchIdx] = { ...branches[branchIdx], operatingHours: hours };
      return { ...prev, branches };
    });
  };

  const addCustomTest = () => {
    setFormData(prev => ({
      ...prev,
      customTests: [...prev.customTests, { name: '', category: '', price: '' }],
    }));
  };

  const updateCustomTest = (index: number, field: string, value: string) => {
    setFormData(prev => {
      const updated = [...prev.customTests];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, customTests: updated };
    });
  };

  const removeCustomTest = (index: number) => {
    setFormData(prev => ({
      ...prev,
      customTests: prev.customTests.filter((_, i) => i !== index),
    }));
  };

  // ─── Validation ────────────────────────────────────────────────
  const validateStep1 = () =>
    formData.labName && formData.registrationNumber && formData.email && formData.phone && formData.contactPersonName;

  const validateStep2 = () =>
    formData.branches.every(b => b.address.trim().length > 0);

  const validateStep3 = () =>
    formData.selectedTests.length > 0 || formData.selectedCategories.length > 0 || formData.customTests.length > 0;

  // ─── Navigation ────────────────────────────────────────────────
  const goToStep = (step: number) => {
    if (step === currentStep || step > maxVisitedStep) return;
    setDirection(step > currentStep ? 1 : -1);
    setCurrentStep(step);
  };

  const handleNext = () => {
    if (currentStep === 1 && !validateStep1()) {
      setSubmitResult({ type: 'error', message: 'Please fill in all required fields.' });
      return;
    }
    if (currentStep === 2 && !validateStep2()) {
      setSubmitResult({ type: 'error', message: 'Please enter an address for each branch.' });
      return;
    }
    if (currentStep === 3 && !validateStep3()) {
      setSubmitResult({ type: 'error', message: 'Please select at least one test or category.' });
      return;
    }
    setSubmitResult(null);
    const next = Math.min(currentStep + 1, STEPS.length);
    setDirection(1);
    setCurrentStep(next);
    setMaxVisitedStep(prev => Math.max(prev, next));
  };

  const handlePrevious = () => {
    setSubmitResult(null);
    setDirection(-1);
    setCurrentStep(prev => Math.max(prev - 1, 1));
  };

  // ─── Submit ────────────────────────────────────────────────────
  const handleSubmit = async () => {
    const spamResult = runAntiSpamChecks({
      honeypotValue: honeypot,
      action: 'lab-application',
      rateLimit: { maxAttempts: 3, windowMs: 600000 },
      timestampTracker,
      minSubmitTimeMs: 10000,
    });
    if (spamResult === '__silent_drop__') return;
    if (spamResult) {
      setSubmitResult({ type: 'error', message: spamResult });
      return;
    }

    setSubmitting(true);
    setSubmitResult(null);

    try {
      if (!supabase) throw new Error('Lab registration is unavailable.');
      {
        const { error } = await supabase.from('lab_applications').insert({
          lab_name: formData.labName,
          registration_number: formData.registrationNumber,
          lab_type: formData.labType,
          contact_person_name: formData.contactPersonName,
          email: formData.email,
          phone: formData.phone,
          website: formData.website,
          branches: formData.branches.map(b => ({
            name: b.name,
            address: b.address,
            latitude: b.latitude,
            longitude: b.longitude,
            city: b.city,
            state: b.state,
            phone: b.phone,
            operating_hours: b.operatingHours,
          })),
          test_catalog: {
            selected_tests: formData.selectedTests,
            selected_categories: formData.selectedCategories,
            custom_tests: formData.customTests,
          },
          home_collection: formData.homeCollectionAvailable,
          turnaround_time_hours: parseInt(formData.turnaroundTime) || 24,
          status: 'pending',
        });

        if (error) throw error;
      }

      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setSubmitResult({
        type: 'error',
        message: err.message || 'Something went wrong. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const progress = (currentStep / STEPS.length) * 100;

  // ─── Page Footer ──────────────────────────────────────────────
  const PageFooter = () => (
    <footer className="bg-slate-800 text-white mt-auto">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <p className="text-slate-400 text-sm">
          © 2025 Health Provida. Diagnostic Laboratory Network.
        </p>
        <nav className="flex flex-wrap items-center gap-4 sm:gap-6 text-sm">
          <Link to="/terms" className="text-slate-400 hover:text-white transition-colors">Terms of Service</Link>
          <Link to="/privacy" className="text-slate-400 hover:text-white transition-colors">Privacy Policy</Link>
          <Link to="/contact" className="text-slate-400 hover:text-white transition-colors">Contact Support</Link>
        </nav>
      </div>
    </footer>
  );

  // ═══════════════════════════════════════════════════════════════
  //  SUCCESS STATE
  // ═══════════════════════════════════════════════════════════════
  if (submitted) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="w-full bg-white border-b border-gray-200 py-4">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <Link to="/" className="inline-block">
              <ResponsiveImage src={logo} className="w-28 sm:w-36 h-auto" alt="HealthProvida" />
            </Link>
          </div>
        </header>
        <div className="flex-1 flex items-center justify-center px-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="text-center max-w-lg"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
              className="w-24 h-24 mx-auto mb-8 rounded-full flex items-center justify-center shadow-lg bg-green-600"
            >
              <CheckCircle className="w-12 h-12 text-white" strokeWidth={2.5} />
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="text-3xl md:text-4xl font-bold text-gray-900 mb-4"
            >
              Application Submitted!
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
              className="text-gray-500 text-lg mb-3 leading-relaxed"
            >
              Thank you for applying to join the HealthProvida Diagnostic Network.
              Our team will review your application and get back to you within 3–5 business days.
            </motion.p>
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6 }}
              className="text-gray-400 text-sm mb-10"
            >
              A confirmation email has been sent to <span className="font-medium text-gray-600">{formData.email}</span>
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
            >
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-8 py-3.5 text-white font-semibold rounded-xl bg-blue-600 hover:bg-blue-700 transition-all shadow-md hover:shadow-lg"
              >
                <Home size={18} />
                Return Home
              </Link>
            </motion.div>
          </motion.div>
        </div>
        <PageFooter />
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════
  //  MULTI-STEP FORM
  // ═══════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-50 w-full bg-white border-b border-gray-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-14">
            <Link to="/" className="flex-shrink-0">
              <ResponsiveImage src={logo} className="w-28 sm:w-32 h-auto" alt="HealthProvida" />
            </Link>
            <div className="flex items-center gap-2 text-sm text-gray-500 font-medium">
              <Lock size={14} className="text-gray-400" />
              <span className="hidden sm:inline">Laboratory Registration</span>
            </div>
          </div>
        </div>
      </header>

      {/* Step Progress Section */}
      <div className="bg-white border-b border-gray-100">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-0">
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-xs font-bold tracking-wider uppercase text-teal-600">
                Step {currentStep} of {STEPS.length}
              </span>
              <h2 className="text-2xl md:text-3xl font-bold text-gray-900 mt-0.5">
                {currentStep === 1 && 'Laboratory Details'}
                {currentStep === 2 && 'Branch Locations'}
                {currentStep === 3 && 'Test Catalog'}
                {currentStep === 4 && 'Review & Submit'}
              </h2>
            </div>
            <span className="hidden sm:block text-sm text-gray-400 font-medium">
              {currentStep === 1 && 'Organisation Details'}
              {currentStep === 2 && 'Locations & Hours'}
              {currentStep === 3 && 'Available Tests'}
              {currentStep === 4 && 'Final Review'}
            </span>
          </div>

          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden mb-0">
            <motion.div
              className="h-full rounded-full bg-teal-600"
              initial={false}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            />
          </div>

          <nav className="flex items-center mt-0 -mb-px overflow-x-auto scrollbar-none">
            {STEPS.map((step) => {
              const isActive = currentStep === step.id;
              const isCompleted = step.id < currentStep;
              const isVisited = step.id <= maxVisitedStep;

              return (
                <button
                  key={step.id}
                  onClick={() => goToStep(step.id)}
                  disabled={!isVisited}
                  className={`relative flex-shrink-0 px-3 sm:px-4 py-3 text-xs sm:text-sm font-medium transition-all border-b-2
                    ${isActive
                      ? 'border-teal-600 text-teal-600 font-semibold'
                      : isCompleted
                        ? 'border-transparent text-green-600 hover:text-green-700 cursor-pointer'
                        : isVisited
                          ? 'border-transparent text-gray-400 hover:text-gray-600 cursor-pointer'
                          : 'border-transparent text-gray-300 cursor-not-allowed'
                    }`}
                >
                  {isCompleted && <span className="inline-block mr-1 text-green-600 font-bold">✓</span>}
                  {step.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Form Content */}
      <main className="flex-1">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          {/* Honeypot */}
          <div style={HONEYPOT_STYLES} aria-hidden="true">
            <label htmlFor={`lab-${HONEYPOT_FIELD_NAME}`}>Leave this empty</label>
            <input
              id={`lab-${HONEYPOT_FIELD_NAME}`}
              name={HONEYPOT_FIELD_NAME}
              type="text"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              autoComplete="off"
              tabIndex={-1}
            />
          </div>

          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={currentStep}
              custom={direction}
              variants={{
                initial: (dir: number) => ({ opacity: 0, x: dir * 50 }),
                animate: { opacity: 1, x: 0 },
                exit: (dir: number) => ({ opacity: 0, x: dir * -50 }),
              }}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.28, ease: 'easeInOut' }}
            >
              {/* ═══ Step 1: Lab Info ═══════════════════════════════ */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <p className="text-gray-500 mb-6">
                      Provide information about your diagnostic laboratory organisation.
                    </p>

                    <div className="space-y-5">
                      <div className="grid md:grid-cols-2 gap-5">
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-2">
                            Laboratory Name <span className="text-red-400">*</span>
                          </label>
                          <input
                            type="text"
                            name="labName"
                            value={formData.labName}
                            onChange={handleInputChange}
                            placeholder="e.g. MedLab Diagnostics"
                            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all bg-white"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-2">
                            Laboratory Type
                          </label>
                          <select
                            name="labType"
                            value={formData.labType}
                            onChange={handleInputChange}
                            className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all appearance-none bg-white"
                          >
                            <option value="">Select Type</option>
                            <option value="Standalone Diagnostic Lab">Standalone Diagnostic Lab</option>
                            <option value="Hospital-based Lab">Hospital-based Lab</option>
                            <option value="Reference / Specialist Lab">Reference / Specialist Lab</option>
                            <option value="Point-of-Care Testing">Point-of-Care Testing</option>
                            <option value="Research Lab">Research Lab</option>
                            <option value="Collection Centre">Collection Centre</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Registration / Accreditation Number <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="text"
                          name="registrationNumber"
                          value={formData.registrationNumber}
                          onChange={handleInputChange}
                          placeholder="e.g. MLSCN/REG/12345"
                          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all bg-white"
                          required
                        />
                        <p className="mt-1.5 text-xs text-gray-400">
                          Medical Laboratory Science Council of Nigeria (MLSCN) or equivalent registration.
                        </p>
                      </div>

                      <hr className="border-gray-100 my-2" />

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Contact Person <span className="text-red-400">*</span>
                        </label>
                        <div className="relative">
                          <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                          <input
                            type="text"
                            name="contactPersonName"
                            value={formData.contactPersonName}
                            onChange={handleInputChange}
                            placeholder="Full name of primary contact"
                            className="w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all bg-white"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid md:grid-cols-2 gap-5">
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-2">
                            Email Address <span className="text-red-400">*</span>
                          </label>
                          <div className="relative">
                            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                            <input
                              type="email"
                              name="email"
                              value={formData.email}
                              onChange={handleInputChange}
                              placeholder="lab@example.com"
                              className="w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all bg-white"
                              required
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-2">
                            Phone Number <span className="text-red-400">*</span>
                          </label>
                          <div className="relative">
                            <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                            <input
                              type="tel"
                              name="phone"
                              value={formData.phone}
                              onChange={handleInputChange}
                              placeholder="+234 123 456 7890"
                              className="w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all bg-white"
                              required
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Website (optional)
                        </label>
                        <input
                          type="url"
                          name="website"
                          value={formData.website}
                          onChange={handleInputChange}
                          placeholder="https://www.yourlab.com"
                          className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ═══ Step 2: Branch Locations ═════════════════════ */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  {formData.branches.map((branch, branchIdx) => (
                    <div key={branchIdx} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                          <MapPin className="h-5 w-5 text-teal-600" />
                          {branch.name || `Branch ${branchIdx + 1}`}
                        </h3>
                        {formData.branches.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeBranch(branchIdx)}
                            className="text-red-500 hover:text-red-700 text-sm flex items-center gap-1"
                          >
                            <Trash2 size={14} /> Remove
                          </button>
                        )}
                      </div>

                      <div className="space-y-4">
                        <div className="grid md:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2">Branch Name</label>
                            <input
                              type="text"
                              value={branch.name}
                              onChange={(e) => updateBranch(branchIdx, 'name', e.target.value)}
                              className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-2">Branch Phone</label>
                            <input
                              type="tel"
                              value={branch.phone}
                              onChange={(e) => updateBranch(branchIdx, 'phone', e.target.value)}
                              placeholder="+234 ..."
                              className="w-full px-4 py-3 border border-gray-200 rounded-xl text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent bg-white"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-2">
                            Address <span className="text-red-400">*</span>
                          </label>
                          <AddressAutocomplete
                            name={`branch-address-${branchIdx}`}
                            value={branch.address}
                            onChange={(e: any) => updateBranch(branchIdx, 'address', e.target.value)}
                            onAddressSelect={(address: string, lat: number, lng: number, city: string, state: string) => {
                              const branches = [...formData.branches];
                              branches[branchIdx] = {
                                ...branches[branchIdx],
                                address,
                                latitude: lat,
                                longitude: lng,
                                city: city || '',
                                state: state || '',
                              };
                              setFormData(prev => ({ ...prev, branches }));
                            }}
                            placeholder="Start typing the branch address..."
                            required
                            inputClassName="!py-3 !rounded-xl !border-gray-200 focus:!ring-teal-500"
                          />
                          {branch.latitude && branch.longitude && (
                            <div className="mt-2 flex items-center gap-2 text-xs text-green-600">
                              <CheckCircle size={12} />
                              Location captured: {branch.city}{branch.state ? `, ${branch.state}` : ''}
                            </div>
                          )}
                        </div>

                        {/* Operating Hours */}
                        <div>
                          <label className="block text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                            <Clock size={14} /> Operating Hours
                          </label>
                          <div className="space-y-2">
                            {branch.operatingHours.map((hour, hourIdx) => (
                              <div key={hour.day} className="flex items-center gap-3 text-sm">
                                <label className="flex items-center gap-2 w-28 flex-shrink-0">
                                  <input
                                    type="checkbox"
                                    checked={hour.isOpen}
                                    onChange={(e) => updateBranchHours(branchIdx, hourIdx, 'isOpen', e.target.checked)}
                                    className="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                                  />
                                  <span className={hour.isOpen ? 'text-gray-700' : 'text-gray-400'}>{hour.day}</span>
                                </label>
                                {hour.isOpen ? (
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="time"
                                      value={hour.openTime}
                                      onChange={(e) => updateBranchHours(branchIdx, hourIdx, 'openTime', e.target.value)}
                                      className="px-2 py-1 border border-gray-200 rounded-lg text-gray-700 text-sm focus:ring-teal-500"
                                    />
                                    <span className="text-gray-400">to</span>
                                    <input
                                      type="time"
                                      value={hour.closeTime}
                                      onChange={(e) => updateBranchHours(branchIdx, hourIdx, 'closeTime', e.target.value)}
                                      className="px-2 py-1 border border-gray-200 rounded-lg text-gray-700 text-sm focus:ring-teal-500"
                                    />
                                  </div>
                                ) : (
                                  <span className="text-gray-400 text-xs">Closed</span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={addBranch}
                    className="w-full py-3 border-2 border-dashed border-gray-300 rounded-2xl text-gray-500 hover:border-teal-400 hover:text-teal-600 transition-all flex items-center justify-center gap-2"
                  >
                    <Plus size={18} /> Add Another Branch
                  </button>
                </div>
              )}

              {/* ═══ Step 3: Test Catalog ═════════════════════════ */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  {/* Test Categories */}
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <h3 className="text-base font-semibold text-gray-900 mb-1">Lab Departments</h3>
                    <p className="text-gray-500 text-sm mb-4">Select the departments your laboratory operates.</p>
                    <div className="flex flex-wrap gap-2">
                      {testCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategory(cat)}
                          className={`px-4 py-2.5 text-sm rounded-full border-2 transition-all duration-200
                            ${formData.selectedCategories.includes(cat)
                              ? 'border-teal-600 bg-teal-50 text-teal-700 font-medium shadow-sm'
                              : 'border-gray-200 text-gray-600 hover:border-teal-300 hover:shadow-sm bg-white'
                            }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Common Tests */}
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <h3 className="text-base font-semibold text-gray-900 mb-1">Common Tests</h3>
                    <p className="text-gray-500 text-sm mb-4">Select the tests your lab can perform.</p>
                    <div className="flex flex-wrap gap-2 mb-4">
                      {commonTests.map((test) => (
                        <button
                          key={test}
                          type="button"
                          onClick={() => toggleTest(test)}
                          className={`px-3 py-2 text-xs sm:text-sm rounded-full border-2 transition-all duration-200
                            ${formData.selectedTests.includes(test)
                              ? 'border-green-600 bg-green-50 text-green-700 font-medium shadow-sm'
                              : 'border-gray-200 text-gray-600 hover:border-green-300 hover:shadow-sm bg-white'
                            }`}
                        >
                          {test}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Custom Tests */}
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h3 className="text-base font-semibold text-gray-900 mb-1">Custom Tests</h3>
                        <p className="text-gray-500 text-sm">Add specialised tests not listed above.</p>
                      </div>
                      <button
                        type="button"
                        onClick={addCustomTest}
                        className="text-teal-600 hover:text-teal-700 text-sm font-medium flex items-center gap-1"
                      >
                        <Plus size={16} /> Add Test
                      </button>
                    </div>

                    {formData.customTests.map((ct, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-3 mb-3">
                        <input
                          className="col-span-5 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-teal-500 focus:border-transparent bg-white"
                          placeholder="Test name"
                          value={ct.name}
                          onChange={(e) => updateCustomTest(idx, 'name', e.target.value)}
                        />
                        <input
                          className="col-span-4 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-teal-500 focus:border-transparent bg-white"
                          placeholder="Category"
                          value={ct.category}
                          onChange={(e) => updateCustomTest(idx, 'category', e.target.value)}
                        />
                        <input
                          className="col-span-2 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-teal-500 focus:border-transparent bg-white"
                          placeholder="₦ Price"
                          value={ct.price}
                          onChange={(e) => updateCustomTest(idx, 'price', e.target.value)}
                        />
                        <button
                          type="button"
                          onClick={() => removeCustomTest(idx)}
                          className="col-span-1 flex items-center justify-center text-red-400 hover:text-red-600"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Additional Options */}
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Additional Options</h3>
                    <div className="space-y-4">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData.homeCollectionAvailable}
                          onChange={(e) => setFormData(prev => ({ ...prev, homeCollectionAvailable: e.target.checked }))}
                          className="rounded border-gray-300 text-teal-600 focus:ring-teal-500 w-5 h-5"
                        />
                        <div>
                          <span className="text-sm font-medium text-gray-700">Home Sample Collection Available</span>
                          <p className="text-xs text-gray-400">Phlebotomists can visit patients at home</p>
                        </div>
                      </label>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Average Turnaround Time
                        </label>
                        <select
                          value={formData.turnaroundTime}
                          onChange={(e) => setFormData(prev => ({ ...prev, turnaroundTime: e.target.value }))}
                          className="w-full sm:w-64 px-4 py-3 border border-gray-200 rounded-xl text-gray-900 focus:ring-teal-500 appearance-none bg-white"
                        >
                          <option value="6">6 hours</option>
                          <option value="12">12 hours</option>
                          <option value="24">24 hours (1 day)</option>
                          <option value="48">48 hours (2 days)</option>
                          <option value="72">72 hours (3 days)</option>
                          <option value="168">1 week</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ═══ Step 4: Review & Submit ══════════════════════ */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  {/* Lab Info Summary */}
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FlaskConical className="h-5 w-5 text-teal-600" />
                        Laboratory Details
                      </h3>
                      <button
                        onClick={() => goToStep(1)}
                        className="text-sm text-teal-600 hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                      <div><dt className="text-gray-500">Lab Name</dt><dd className="font-medium text-gray-900">{formData.labName}</dd></div>
                      <div><dt className="text-gray-500">Type</dt><dd className="font-medium text-gray-900">{formData.labType || 'Not specified'}</dd></div>
                      <div><dt className="text-gray-500">Reg. Number</dt><dd className="font-medium text-gray-900">{formData.registrationNumber}</dd></div>
                      <div><dt className="text-gray-500">Contact</dt><dd className="font-medium text-gray-900">{formData.contactPersonName}</dd></div>
                      <div><dt className="text-gray-500">Email</dt><dd className="font-medium text-gray-900">{formData.email}</dd></div>
                      <div><dt className="text-gray-500">Phone</dt><dd className="font-medium text-gray-900">{formData.phone}</dd></div>
                    </dl>
                  </div>

                  {/* Branches Summary */}
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <MapPin className="h-5 w-5 text-teal-600" />
                        Branches ({formData.branches.length})
                      </h3>
                      <button
                        onClick={() => goToStep(2)}
                        className="text-sm text-teal-600 hover:underline"
                      >
                        Edit
                      </button>
                    </div>
                    <div className="space-y-3">
                      {formData.branches.map((b, i) => (
                        <div key={i} className="p-3 bg-gray-50 rounded-xl">
                          <p className="font-medium text-gray-900 text-sm">{b.name}</p>
                          <p className="text-xs text-gray-500">{b.address || 'No address entered'}</p>
                          {b.city && <p className="text-xs text-gray-400">{b.city}{b.state ? `, ${b.state}` : ''}</p>}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Test Catalog Summary */}
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 sm:p-8">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <Microscope className="h-5 w-5 text-teal-600" />
                        Test Catalog
                      </h3>
                      <button
                        onClick={() => goToStep(3)}
                        className="text-sm text-teal-600 hover:underline"
                      >
                        Edit
                      </button>
                    </div>

                    {formData.selectedCategories.length > 0 && (
                      <div className="mb-3">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Departments</p>
                        <div className="flex flex-wrap gap-1.5">
                          {formData.selectedCategories.map(c => (
                            <span key={c} className="px-2.5 py-1 bg-teal-50 text-teal-700 rounded-full text-xs font-medium">{c}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {formData.selectedTests.length > 0 && (
                      <div className="mb-3">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                          Tests ({formData.selectedTests.length})
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {formData.selectedTests.map(t => (
                            <span key={t} className="px-2.5 py-1 bg-green-50 text-green-700 rounded-full text-xs font-medium">{t}</span>
                          ))}
                        </div>
                      </div>
                    )}

                    {formData.customTests.length > 0 && (
                      <div className="mb-3">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Custom Tests</p>
                        <div className="flex flex-wrap gap-1.5">
                          {formData.customTests.filter(ct => ct.name).map((ct, i) => (
                            <span key={i} className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full text-xs font-medium">
                              {ct.name}{ct.price ? ` — ₦${ct.price}` : ''}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="text-sm text-gray-500 mt-3 space-y-1">
                      <p>🏠 Home collection: {formData.homeCollectionAvailable ? 'Yes' : 'No'}</p>
                      <p>⏱ Turnaround time: {formData.turnaroundTime} hours</p>
                    </div>
                  </div>
                </div>
              )}

            </motion.div>
          </AnimatePresence>

          {/* Error / Submit Result */}
          {submitResult && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={`mt-4 p-4 rounded-xl text-sm ${
                submitResult.type === 'error'
                  ? 'bg-red-50 border border-red-200 text-red-700'
                  : 'bg-green-50 border border-green-200 text-green-700'
              }`}
            >
              {submitResult.message}
            </motion.div>
          )}

          {/* Navigation Buttons */}
          <div className="flex items-center justify-between mt-8">
            {currentStep > 1 ? (
              <button
                type="button"
                onClick={handlePrevious}
                className="flex items-center gap-2 px-6 py-3 text-gray-600 font-medium rounded-xl hover:bg-gray-100 transition-all"
              >
                <ArrowLeft size={18} /> Back
              </button>
            ) : (
              <div />
            )}

            {currentStep < STEPS.length ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-2 px-8 py-3 text-white font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 transition-all shadow-md hover:shadow-lg"
              >
                Continue <ArrowRight size={18} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="flex items-center gap-2 px-8 py-3 text-white font-semibold rounded-xl bg-green-600 hover:bg-green-700 transition-all shadow-md hover:shadow-lg disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <CheckCircle size={18} /> Submit Application
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </main>

      <PageFooter />
    </div>
  );
}
