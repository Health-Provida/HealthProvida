import React from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';

const PaymentTermsPage = () => {
  return (
    <>
      <Helmet>
        <title>Payment Terms | HealthProvida</title>
        <meta name="description" content="HealthProvida Payment Terms — fees, refund policy, and Paystack payment processing." />
      </Helmet>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">Payment Terms of Service</h1>
        <p className="text-sm text-gray-500 mb-8">Last Updated: 1 December 2026</p>

        <div className="prose prose-gray max-w-none space-y-8">
          <section className="bg-green-50 p-5 rounded-xl border border-green-200">
            <p className="text-green-800 text-sm leading-relaxed">
              All payments on HealthProvida are processed securely through <strong>Paystack</strong>, a licensed Payment Service Provider
              regulated by the Central Bank of Nigeria (CBN). Your payment card details are never stored on our servers.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">1. Payment Methods</h2>
            <p className="text-gray-700 leading-relaxed">We accept the following payment methods via Paystack:</p>
            <ul className="list-disc list-inside text-gray-700 space-y-1 mt-2">
              <li>Nigerian debit cards (Verve, Mastercard, Visa)</li>
              <li>Bank transfers</li>
              <li>USSD banking</li>
              <li>Mobile money</li>
            </ul>
            <p className="text-gray-700 leading-relaxed mt-2">All transactions are denominated in Nigerian Naira (₦).</p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">2. Fee Structure</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="text-left p-3 border border-gray-200 font-semibold">Service</th>
                    <th className="text-left p-3 border border-gray-200 font-semibold">Fee</th>
                    <th className="text-left p-3 border border-gray-200 font-semibold">When Charged</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-3 border border-gray-200">GP Consultation</td>
                    <td className="p-3 border border-gray-200">Set by provider (displayed at booking)</td>
                    <td className="p-3 border border-gray-200">At time of booking</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="p-3 border border-gray-200">Specialist Consultation</td>
                    <td className="p-3 border border-gray-200">Set by provider (displayed at booking)</td>
                    <td className="p-3 border border-gray-200">At time of booking</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-gray-200">Laboratory Tests</td>
                    <td className="p-3 border border-gray-200">Per test catalog pricing</td>
                    <td className="p-3 border border-gray-200">At time of booking</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="p-3 border border-gray-200">HealthProvida Platform Fee</td>
                    <td className="p-3 border border-gray-200">Included in displayed price</td>
                    <td className="p-3 border border-gray-200">At time of booking</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-gray-700 leading-relaxed mt-3 text-sm">
              All prices displayed on the platform are inclusive of applicable fees. The final amount shown at checkout is the total you will be charged.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">3. Cancellation & Refund Policy</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="text-left p-3 border border-gray-200 font-semibold">Cancellation Timing</th>
                    <th className="text-left p-3 border border-gray-200 font-semibold">Refund</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-3 border border-gray-200">More than 24 hours before appointment</td>
                    <td className="p-3 border border-gray-200 text-green-700 font-medium">100% refund</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="p-3 border border-gray-200">Within 24 hours of appointment</td>
                    <td className="p-3 border border-gray-200 text-amber-700 font-medium">50% refund</td>
                  </tr>
                  <tr>
                    <td className="p-3 border border-gray-200">No-show (missed appointment)</td>
                    <td className="p-3 border border-gray-200 text-red-700 font-medium">No refund</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="p-3 border border-gray-200">Provider cancellation</td>
                    <td className="p-3 border border-gray-200 text-green-700 font-medium">100% refund or free reschedule</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-gray-700 leading-relaxed mt-3">
              Refunds are processed within 5–10 business days and returned to the original payment method. For bank transfers, refunds
              may take up to 14 business days depending on your bank.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">4. Rescheduling Fees</h2>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li>First reschedule: Free (subject to slot availability).</li>
              <li>Subsequent reschedules for the same appointment: May incur a ₦500 rescheduling fee.</li>
              <li>Rescheduling must be done at least 2 hours before the original appointment time.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">5. Laboratory Test Payments</h2>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li>Lab test fees are charged at the time of booking and cover the full cost of the selected test(s).</li>
              <li>If a test cannot be completed due to sample quality issues, a free recollection will be arranged.</li>
              <li>Home collection fees (where applicable) are displayed separately and added to the total at checkout.</li>
              <li>Lab test refunds are only issued if the test cannot be performed and no sample has been collected.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">6. Payment Security</h2>
            <ul className="list-disc list-inside text-gray-700 space-y-2 leading-relaxed">
              <li>All transactions are encrypted using TLS 1.3.</li>
              <li>Paystack is PCI DSS Level 1 certified — the highest level of payment security certification.</li>
              <li>We do not store your credit/debit card numbers, CVV, or PIN on our servers.</li>
              <li>Transaction references (e.g., HP-BK-XXXXX) are generated for every payment for your records.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">7. HMO & Insurance Payments</h2>
            <p className="text-gray-700 leading-relaxed">
              For patients with Health Maintenance Organisation (HMO) coverage, applicable services may be billed directly to your HMO.
              You are responsible for confirming your HMO coverage with the provider before booking. Any services not covered by your HMO
              plan will be charged to you directly.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">8. Disputes</h2>
            <p className="text-gray-700 leading-relaxed">
              If you believe you have been incorrectly charged, please contact our support team at{' '}
              <a href="mailto:billing@healthprovida.com.ng" className="text-blue-600 hover:underline">billing@healthprovida.com.ng</a>{' '}
              within 30 days of the transaction. We will investigate and resolve the dispute within 14 business days.
            </p>
          </section>

          <section className="bg-gray-50 p-6 rounded-xl border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 mb-2">Billing Support</h2>
            <p className="text-gray-700">
              Health Provida Technologies Ltd.<br />
              Email: <a href="mailto:billing@healthprovida.com.ng" className="text-blue-600 hover:underline">billing@healthprovida.com.ng</a><br />
              Phone: 01-229-0001 (Mon–Fri, 9 AM – 5 PM WAT)
            </p>
          </section>
        </div>
      </div>
    </>
  );
};

export default PaymentTermsPage;
