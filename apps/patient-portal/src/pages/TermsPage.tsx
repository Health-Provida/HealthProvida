import React from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';

const TermsPage = () => {
  return (
    <>
      <Helmet>
        <title>Terms of Service | HealthProvida</title>
        <meta name="description" content="HealthProvida Terms of Service — platform usage terms, booking policies, and user responsibilities." />
      </Helmet>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">Terms of Service</h1>
        <p className="text-sm text-gray-500 mb-8">Last Updated: 1 December 2026</p>

        <div className="prose prose-gray max-w-none space-y-8">
          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">1. Acceptance of Terms</h2>
            <p className="text-gray-700 leading-relaxed">
              By accessing or using the HealthProvida platform ("Platform"), operated by Health Provida Technologies Ltd. ("Company", "we", "us"),
              you agree to be bound by these Terms of Service ("Terms"). If you do not agree to these Terms, you may not access or use the Platform.
              These Terms are governed by the laws of the Federal Republic of Nigeria, including the Nigeria Data Protection Regulation (NDPR) 2019
              and the Cybercrimes (Prohibition, Prevention, etc.) Act 2015.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">2. Description of Service</h2>
            <p className="text-gray-700 leading-relaxed">
              HealthProvida is a healthcare marketplace platform that enables patients to search for verified healthcare providers (clinics, hospitals,
              and diagnostic laboratories) in Nigeria, book appointments, access laboratory results, and communicate with providers. The Platform
              acts solely as an intermediary connecting patients with independent healthcare providers. We do not provide medical services, diagnoses,
              or treatment.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">3. User Accounts</h2>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li>You must be at least 18 years of age to create an account. Parents or guardians may create accounts on behalf of minors.</li>
              <li>You are responsible for maintaining the confidentiality of your account credentials.</li>
              <li>You agree to provide accurate, current, and complete information during registration.</li>
              <li>We reserve the right to suspend or terminate accounts that violate these Terms.</li>
              <li>Account authentication is handled via secure one-time password (OTP) sent to your registered email address.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">4. Booking & Appointment Policies</h2>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li>Appointment bookings are subject to provider availability and confirmation.</li>
              <li>Consultation fees are set by individual healthcare providers and displayed at the time of booking.</li>
              <li>A unique booking reference (e.g., HP-BK-XXXXX) is generated for each confirmed appointment.</li>
              <li><strong>Cancellation policy:</strong> Cancellations made more than 24 hours before the appointment receive a full refund. Cancellations within 24 hours receive a 50% refund. No-shows forfeit the booking fee.</li>
              <li>Rescheduling is permitted subject to slot availability and may incur applicable no-show fees for missed original appointments.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">5. Provider Obligations</h2>
            <p className="text-gray-700 leading-relaxed">
              Healthcare providers listed on the Platform are independent professionals and organisations. They are solely responsible for the quality
              of care delivered, maintaining valid medical licenses, and complying with applicable Nigerian health regulations. HealthProvida verifies
              provider credentials during the onboarding process but does not guarantee the quality, safety, or appropriateness of any medical service rendered.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">6. Payments</h2>
            <p className="text-gray-700 leading-relaxed">
              All payments are processed securely through Paystack, a licensed Payment Service Provider regulated by the Central Bank of Nigeria.
              The Platform does not store your payment card details. Payment terms, refund policies, and fee structures are further detailed in our{' '}
              <Link to="/payment-terms" className="text-blue-600 hover:underline">Payment Terms</Link>.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">7. Emergency Services Disclaimer</h2>
            <p className="text-gray-700 leading-relaxed font-medium text-red-800 bg-red-50 p-4 rounded-lg border border-red-200">
              HealthProvida is NOT an emergency medical service. The triage safety check on our booking flow is an advisory tool only and does not
              constitute medical advice. If you are experiencing a medical emergency, please call 112 (Nigeria Emergency Line) or proceed to the
              nearest Accident & Emergency (A&E) department immediately.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">8. Intellectual Property</h2>
            <p className="text-gray-700 leading-relaxed">
              All content, trademarks, logos, and software on the Platform are the property of Health Provida Technologies Ltd. or its licensors.
              You may not reproduce, distribute, or create derivative works without our prior written consent.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">9. Limitation of Liability</h2>
            <p className="text-gray-700 leading-relaxed">
              To the fullest extent permitted by Nigerian law, Health Provida Technologies Ltd. shall not be liable for any indirect, incidental,
              special, consequential, or punitive damages arising from your use of the Platform, including but not limited to loss of data, loss of
              profits, or damages arising from medical services rendered by healthcare providers listed on the Platform.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">10. Dispute Resolution</h2>
            <p className="text-gray-700 leading-relaxed">
              Any disputes arising from these Terms shall be resolved through mediation in Abuja, Nigeria. If mediation fails, disputes shall be
              submitted to the jurisdiction of the Nigerian courts. These Terms are governed by the laws of the Federal Republic of Nigeria.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">11. Changes to Terms</h2>
            <p className="text-gray-700 leading-relaxed">
              We reserve the right to modify these Terms at any time. Users will be notified of material changes via email or in-app notification.
              Continued use of the Platform after changes constitutes acceptance of the modified Terms.
            </p>
          </section>

          <section className="bg-gray-50 p-6 rounded-xl border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 mb-2">Contact Us</h2>
            <p className="text-gray-700">
              Health Provida Technologies Ltd.<br />
              Plot 17, Step One, Aso Garden Estate, Karsana, Abuja<br />
              Email: <a href="mailto:legal@healthprovida.com.ng" className="text-blue-600 hover:underline">legal@healthprovida.com.ng</a><br />
              Phone: 01-229-0001
            </p>
          </section>
        </div>
      </div>
    </>
  );
};

export default TermsPage;
