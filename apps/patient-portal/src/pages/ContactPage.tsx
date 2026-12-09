import React, { useState, useEffect, useRef } from 'react';
import { Helmet } from 'react-helmet';
import { Mail, Phone, MapPin, Send, Loader2 } from 'lucide-react';
import { supabase } from '@/utils/supabase';
import { useToast } from '@/components/ui/use-toast';
import {
  HONEYPOT_FIELD_NAME,
  HONEYPOT_STYLES,
  createTimestampTracker,
  runAntiSpamChecks,
} from '@/utils/antiSpam';

const SUBJECT_OPTIONS = [
  'Patient Support',
  'Provider Support',
  'Lab Support',
  'General Inquiry',
] as const;

const ContactPage = () => {
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [honeypot, setHoneypot] = useState('');
  const timestampTrackerRef = useRef<ReturnType<typeof createTimestampTracker> | null>(null);

  useEffect(() => {
    const tracker = createTimestampTracker();
    tracker.getLoadTime();
    timestampTrackerRef.current = tracker;
  }, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Anti-spam checks
    const spamResult = runAntiSpamChecks({
      honeypotValue: honeypot,
      action: 'contact-form',
      rateLimit: { maxAttempts: 3, windowMs: 60000 },
      timestampTracker: timestampTrackerRef.current,
      minSubmitTimeMs: 2000,
    });

    if (spamResult === '__silent_drop__') {
      // Fake success to not reveal detection
      toast({
        title: 'Message Sent',
        description: 'Thank you for reaching out. We will get back to you shortly.',
      });
      return;
    }

    if (spamResult) {
      toast({
        title: 'Please wait',
        description: spamResult,
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      if (!supabase) {
        throw new Error('Database connection is not available. Please try again later.');
      }

      const { error } = await supabase.from('contact_messages').insert({
        sender_name: formData.name,
        sender_email: formData.email,
        phone: formData.phone || null,
        subject: formData.subject,
        message: formData.message,
        status: 'new',
      });

      if (error) throw error;

      toast({
        title: 'Message Sent Successfully!',
        description:
          'Thank you for reaching out. Our team will review your message and get back to you within 24–48 hours.',
      });

      setFormData({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err: any) {
      toast({
        title: 'Failed to send message',
        description: err?.message || 'Something went wrong. Please try again later.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Helmet>
        <title>Contact Us | HealthProvida</title>
        <meta
          name="description"
          content="Get in touch with the HealthProvida team. We're here to help patients, providers, and labs."
        />
      <meta property="og:type" content="website" />
        <meta property="og:title" content="Contact Us | HealthProvida" />
        <meta property="og:description" content="Get in touch with the HealthProvida team. We're here to help patients, providers, and labs." />
        <meta property="og:url" content={window.location.origin + window.location.pathname} />
      </Helmet>

      <section>
        <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-16">
          {/* Header */}
          <div className="max-w-4xl mx-auto text-center mb-12">
            <h1 className="text-4xl md:text-5xl font-bold text-gray-800 mb-4">
              We're Here to Help
            </h1>
            <p className="text-lg text-gray-600">
              Have a question or need support? Send us a message and our team will get back to you.
            </p>
          </div>

          {/* Contact Form */}
          <div className="max-w-2xl mx-auto mb-16">
            <div className="bg-white p-8 rounded-xl shadow-lg">
              <h2 className="text-2xl font-bold text-gray-800 mb-6">Send Us a Message</h2>
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Honeypot — hidden from users, traps bots */}
                <div style={HONEYPOT_STYLES} aria-hidden="true">
                  <label htmlFor={HONEYPOT_FIELD_NAME}>Website URL</label>
                  <input
                    type="text"
                    id={HONEYPOT_FIELD_NAME}
                    name={HONEYPOT_FIELD_NAME}
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                  />
                </div>

                {/* Name */}
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                    Full Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Your full name"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#246db5] focus:border-transparent outline-none transition-all"
                  />
                </div>

                {/* Email */}
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    required
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="you@example.com"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#246db5] focus:border-transparent outline-none transition-all"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                    Phone Number <span className="text-gray-400">(optional)</span>
                  </label>
                  <input
                    type="tel"
                    id="phone"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+234 801 234 5678"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#246db5] focus:border-transparent outline-none transition-all"
                  />
                </div>

                {/* Subject */}
                <div>
                  <label htmlFor="subject" className="block text-sm font-medium text-gray-700 mb-1">
                    Subject <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="subject"
                    name="subject"
                    required
                    value={formData.subject}
                    onChange={handleChange}
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#246db5] focus:border-transparent outline-none transition-all bg-white"
                  >
                    <option value="" disabled>
                      Select a subject
                    </option>
                    {SUBJECT_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Message */}
                <div>
                  <label htmlFor="message" className="block text-sm font-medium text-gray-700 mb-1">
                    Message <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="message"
                    name="message"
                    required
                    maxLength={2000}
                    rows={5}
                    value={formData.message}
                    onChange={handleChange}
                    placeholder="How can we help you?"
                    className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#246db5] focus:border-transparent outline-none transition-all resize-y"
                  />
                  <p className="text-xs text-gray-400 mt-1 text-right">
                    {formData.message.length}/2000
                  </p>
                </div>

                {/* Submit */}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 bg-[#246db5] hover:bg-[#1e5a96] text-white font-semibold py-3 px-6 rounded-lg transition-colors duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5" />
                      Send Message
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* Info Cards (kept from original) */}
          <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8">
            <div className="bg-white p-8 rounded-xl shadow-lg">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-10 h-10 bg-blue-100 rounded-lg">
                  <Mail className="w-5 h-5 text-[#246db5]" />
                </div>
                <h2 className="text-2xl font-bold text-[#246db5]">For Patients</h2>
              </div>
              <p className="text-gray-700 mb-4">
                If you have questions about booking an appointment, finding a provider, or using the
                platform, please contact our Patient Support team.
              </p>
              <p className="text-gray-700">
                <strong>Email:</strong> support@healthprovida.com.ng
              </p>
              <p className="text-gray-700">
                <strong>Phone:</strong> 01-229-0001 (Mon-Fri, 9 AM - 5 PM)
              </p>
            </div>
            <div className="bg-white p-8 rounded-xl shadow-lg">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-10 h-10 bg-green-100 rounded-lg">
                  <Phone className="w-5 h-5 text-[#10B981]" />
                </div>
                <h2 className="text-2xl font-bold text-[#10B981]">For Providers</h2>
              </div>
              <p className="text-gray-700 mb-4">
                For assistance with your profile, bookings, or any other provider-related inquiries,
                please contact our Provider Success team.
              </p>
              <p className="text-gray-700">
                <strong>Email:</strong> partners@healthprovida.com.ng
              </p>
              <p className="text-gray-700">
                <strong>Phone:</strong> 01-229-0002 (Mon-Fri, 9 AM - 5 PM)
              </p>
            </div>
            <div className="md:col-span-2 bg-white p-8 rounded-xl shadow-lg text-center">
              <div className="flex items-center justify-center gap-3 mb-4">
                <div className="flex items-center justify-center w-10 h-10 bg-gray-100 rounded-lg">
                  <MapPin className="w-5 h-5 text-gray-700" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800">Our Office</h2>
              </div>
              <p className="text-gray-700">Health Provida Technologies Ltd.</p>
              <p className="text-gray-700">
                Plot 17, Step one, Aso Garden Estate, Karsana, Abuja
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};

export default ContactPage;
