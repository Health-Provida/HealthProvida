import React from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';

const PrivacyPage = () => {
  return (
    <>
      <Helmet>
        <title>Privacy Policy | HealthProvida</title>
        <meta name="description" content="HealthProvida Privacy Policy — how we collect, use, and protect your personal and health data under Nigerian data protection law." />
      </Helmet>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">Privacy Policy</h1>
        <p className="text-sm text-gray-500 mb-8">Last Updated: 1 December 2026</p>

        <div className="prose prose-gray max-w-none space-y-8">
          <section className="bg-blue-50 p-5 rounded-xl border border-blue-200">
            <p className="text-blue-800 text-sm leading-relaxed">
              Health Provida Technologies Ltd. ("HealthProvida", "we", "us") is committed to protecting your privacy in accordance with the
              Nigeria Data Protection Regulation (NDPR) 2019 and the Nigeria Data Protection Act (NDPA) 2023. This Privacy Policy describes how
              we collect, use, store, and protect your personal data when you use our platform.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">1. Data We Collect</h2>
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-medium text-gray-800 mb-2">Personal Information</h3>
                <ul className="list-disc list-inside text-gray-700 space-y-1">
                  <li>Full name, email address, and phone number (provided during registration)</li>
                  <li>Date of birth and gender (optional, for patient profile)</li>
                  <li>Profile photograph (optional)</li>
                </ul>
              </div>
              <div>
                <h3 className="text-lg font-medium text-gray-800 mb-2">Health Information</h3>
                <ul className="list-disc list-inside text-gray-700 space-y-1">
                  <li>Symptoms described during the booking flow</li>
                  <li>Appointment history and booking records</li>
                  <li>Laboratory test orders and results</li>
                  <li>HMO (Health Maintenance Organisation) membership details</li>
                </ul>
              </div>
              <div>
                <h3 className="text-lg font-medium text-gray-800 mb-2">Technical Data</h3>
                <ul className="list-disc list-inside text-gray-700 space-y-1">
                  <li>IP address, browser type, and device information</li>
                  <li>Usage patterns, pages visited, and feature interactions</li>
                  <li>Location data (only when you use the map or emergency features, with your consent)</li>
                </ul>
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">2. How We Use Your Data</h2>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li><strong>Service delivery:</strong> To facilitate appointment bookings, messaging with providers, and access to lab results.</li>
              <li><strong>Communication:</strong> To send booking confirmations, appointment reminders (SMS and email), and lab result notifications.</li>
              <li><strong>Payment processing:</strong> To process consultation fees and lab test payments through Paystack.</li>
              <li><strong>Platform improvement:</strong> To analyse usage patterns and improve our services.</li>
              <li><strong>Safety and triage:</strong> To power the booking safety triage check (red flag screening) — this is advisory only and not a medical diagnosis.</li>
              <li><strong>Legal compliance:</strong> To comply with applicable Nigerian laws and regulations.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">3. Data Storage & Security</h2>
            <p className="text-gray-700 leading-relaxed">
              Your data is stored securely using <strong>Supabase</strong>, a trusted cloud database platform with enterprise-grade security features including:
            </p>
            <ul className="list-disc list-inside text-gray-700 space-y-1 mt-2">
              <li>Encryption at rest and in transit (TLS 1.3)</li>
              <li>Row-Level Security (RLS) policies ensuring users can only access their own data</li>
              <li>Regular security audits and compliance monitoring</li>
              <li>Data centres with SOC 2 Type II certification</li>
            </ul>
            <p className="text-gray-700 leading-relaxed mt-3">
              We implement appropriate technical and organisational measures to protect your personal data against unauthorised access,
              alteration, disclosure, or destruction.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">4. Third-Party Data Sharing</h2>
            <p className="text-gray-700 leading-relaxed mb-3">We share your data only with the following trusted third parties, strictly as necessary:</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="text-left p-3 border border-gray-200 font-semibold">Service Provider</th>
                    <th className="text-left p-3 border border-gray-200 font-semibold">Purpose</th>
                    <th className="text-left p-3 border border-gray-200 font-semibold">Data Shared</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-3 border border-gray-200">Paystack</td>
                    <td className="p-3 border border-gray-200">Payment processing</td>
                    <td className="p-3 border border-gray-200">Email, payment amount, transaction reference</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="p-3 border border-gray-200">Termii</td>
                    <td className="p-3 border border-gray-200">SMS notifications</td>
                    <td className="p-3 border border-gray-200">Phone number, message content</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-gray-200">Resend</td>
                    <td className="p-3 border border-gray-200">Email notifications</td>
                    <td className="p-3 border border-gray-200">Email address, message content</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="p-3 border border-gray-200">Google Maps</td>
                    <td className="p-3 border border-gray-200">Map & navigation features</td>
                    <td className="p-3 border border-gray-200">Location coordinates (with consent)</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-gray-200">Healthcare Providers</td>
                    <td className="p-3 border border-gray-200">Appointment & care delivery</td>
                    <td className="p-3 border border-gray-200">Name, contact info, symptoms, booking details</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-gray-700 leading-relaxed mt-3">
              We do not sell your personal data to any third party. We do not share your data with advertisers.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">5. Your Data Protection Rights</h2>
            <p className="text-gray-700 leading-relaxed mb-3">As a data subject under the Nigeria Data Protection Regulation, you have the right to:</p>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li><strong>Access:</strong> Request a copy of all personal data we hold about you.</li>
              <li><strong>Rectification:</strong> Request correction of inaccurate or incomplete data.</li>
              <li><strong>Deletion:</strong> Request deletion of your personal data (subject to legal retention requirements).</li>
              <li><strong>Data portability:</strong> Request your data in a structured, machine-readable format.</li>
              <li><strong>Objection:</strong> Object to the processing of your data for specific purposes.</li>
              <li><strong>Withdraw consent:</strong> Withdraw previously given consent at any time.</li>
            </ul>
            <p className="text-gray-700 leading-relaxed mt-3">
              You may also lodge a complaint with the <a href="https://ndpc.gov.ng/" className="text-blue-700 underline">Nigeria Data Protection Commission</a>.{' '}
              To exercise any of these rights, please contact our Data Protection Officer at{' '}
              <a href="mailto:privacy@healthprovida.com.ng" className="text-blue-600 hover:underline">privacy@healthprovida.com.ng</a>.
              We will respond within 30 days.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">6. Data Retention</h2>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li><strong>Account data:</strong> Retained for the duration of your account plus 2 years after deletion.</li>
              <li><strong>Appointment records:</strong> Retained for 7 years (Nigerian medical records retention requirement).</li>
              <li><strong>Laboratory results:</strong> Retained for 10 years.</li>
              <li><strong>Payment records:</strong> Retained for 6 years (financial record-keeping requirement).</li>
              <li><strong>Communication logs:</strong> Retained for 2 years.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">7. Cookies & Analytics</h2>
            <p className="text-gray-700 leading-relaxed">
              We use essential cookies for authentication and session management. We do not use third-party tracking cookies or advertising trackers.
              Analytics data is collected in aggregate form and does not identify individual users.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">8. Children's Privacy</h2>
            <p className="text-gray-700 leading-relaxed">
              The Platform is not intended for use by children under 13 years of age. We do not knowingly collect personal data from children under 13.
              Parents or guardians who book appointments for minors are responsible for providing consent and accurate information.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">9. Changes to This Policy</h2>
            <p className="text-gray-700 leading-relaxed">
              We may update this Privacy Policy from time to time. Material changes will be notified via email or in-app notification at least 14 days
              before they take effect.
            </p>
          </section>

          <section className="bg-gray-50 p-6 rounded-xl border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 mb-2">Data Protection Officer</h2>
            <p className="text-gray-700">
              Health Provida Technologies Ltd.<br />
              Plot 17, Step One, Aso Garden Estate, Karsana, Abuja<br />
              Email: <a href="mailto:privacy@healthprovida.com.ng" className="text-blue-600 hover:underline">privacy@healthprovida.com.ng</a><br />
              Phone: 01-229-0001
            </p>
          </section>
        </div>
      </div>
    </>
  );
};

export default PrivacyPage;
