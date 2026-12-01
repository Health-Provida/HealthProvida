import React from 'react';
import { Helmet } from 'react-helmet';

const NonDiscriminationPage = () => {
  return (
    <>
      <Helmet>
        <title>Non-Discrimination Policy | HealthProvida</title>
        <meta name="description" content="HealthProvida Non-Discrimination Policy — equal access to healthcare for all Nigerians." />
      </Helmet>

      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 max-w-4xl">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">Non-Discrimination Policy</h1>
        <p className="text-sm text-gray-500 mb-8">Last Updated: 1 December 2026</p>

        <div className="prose prose-gray max-w-none space-y-8">
          <section className="bg-teal-50 p-5 rounded-xl border border-teal-200">
            <p className="text-teal-800 text-sm leading-relaxed font-medium">
              HealthProvida believes that every person in Nigeria deserves equal access to quality healthcare, regardless of who they are
              or where they come from. This policy reflects our commitment to inclusivity, dignity, and respect for all.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">1. Our Commitment</h2>
            <p className="text-gray-700 leading-relaxed">
              Health Provida Technologies Ltd. ("HealthProvida") is committed to providing a platform where all patients can find, access,
              and receive healthcare services without discrimination. In accordance with Section 42 of the Constitution of the Federal Republic
              of Nigeria (1999, as amended), which guarantees the right to freedom from discrimination, we uphold the principle that no person
              shall be denied access to our platform or the healthcare services listed on it on the basis of any protected characteristic.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">2. Protected Characteristics</h2>
            <p className="text-gray-700 leading-relaxed mb-3">
              HealthProvida prohibits discrimination based on, but not limited to, the following characteristics:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                'Ethnicity or tribal origin',
                'Religion or belief',
                'Gender or gender identity',
                'Age',
                'Disability or chronic illness',
                'HIV/AIDS status',
                'Pregnancy or maternity status',
                'Marital or family status',
                'Socioeconomic status',
                'State of origin',
                'Political opinion',
                'Language spoken',
              ].map((item) => (
                <div key={item} className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg border border-gray-200">
                  <span className="w-2 h-2 rounded-full bg-teal-500 flex-shrink-0" />
                  <span className="text-sm text-gray-700">{item}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">3. Obligations of Healthcare Providers</h2>
            <p className="text-gray-700 leading-relaxed">
              All healthcare providers listed on the HealthProvida platform agree to the following as a condition of their participation:
            </p>
            <ul className="list-disc list-inside text-gray-700 space-y-2 mt-2 leading-relaxed">
              <li>Provide care to all patients without discrimination based on any protected characteristic.</li>
              <li>Treat all patients with dignity, respect, and professionalism, in accordance with the Nigerian Medical and Dental Council
                  Code of Medical Ethics.</li>
              <li>Ensure that their facilities are accessible to persons with disabilities to the greatest extent practicable.</li>
              <li>Not refuse treatment or provide inferior care to any patient based on their HIV/AIDS status, in accordance with the
                  HIV and AIDS (Anti-Discrimination) Act 2014.</li>
              <li>Display transparent pricing that does not vary based on a patient's ethnicity, religion, or other protected characteristics.</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">4. Platform Accessibility</h2>
            <p className="text-gray-700 leading-relaxed">
              We strive to make the HealthProvida platform accessible to all users, including those with disabilities. Our ongoing efforts include:
            </p>
            <ul className="list-disc list-inside text-gray-700 space-y-2 mt-2 leading-relaxed">
              <li>Mobile-first responsive design for access on affordable smartphones</li>
              <li>Clear, readable typography and sufficient colour contrast</li>
              <li>Support for screen readers and keyboard navigation</li>
              <li>Simple, intuitive navigation that does not require advanced digital literacy</li>
              <li>Lightweight pages optimised for low-bandwidth mobile networks common in Nigeria</li>
            </ul>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">5. Reporting Discrimination</h2>
            <p className="text-gray-700 leading-relaxed">
              If you experience or witness discrimination by any healthcare provider listed on our platform, we encourage you to report it.
              You can:
            </p>
            <ul className="list-disc list-inside text-gray-700 space-y-2 mt-2 leading-relaxed">
              <li>Submit a report via our <a href="/contact" className="text-blue-600 hover:underline">Contact Page</a> (select "Patient Support" as the subject).</li>
              <li>Email us directly at <a href="mailto:support@healthprovida.com.ng" className="text-blue-600 hover:underline">support@healthprovida.com.ng</a>.</li>
              <li>Leave a review on the provider's profile detailing your experience.</li>
            </ul>
            <p className="text-gray-700 leading-relaxed mt-3">
              All reports are reviewed by our Quality Assurance team. Providers found to have engaged in discriminatory practices may face
              sanctions including warning, suspension, or permanent removal from the platform.
            </p>
          </section>

          <section>
            <h2 className="text-2xl font-semibold text-gray-800 mb-3">6. Our Team</h2>
            <p className="text-gray-700 leading-relaxed">
              HealthProvida is committed to building a diverse and inclusive team. We believe that a team that reflects the diversity of Nigeria
              is better positioned to serve the healthcare needs of all Nigerians. Our employment practices comply with Nigerian labour laws
              and do not discriminate on the basis of any protected characteristic.
            </p>
          </section>

          <section className="bg-gray-50 p-6 rounded-xl border border-gray-200">
            <h2 className="text-lg font-semibold text-gray-800 mb-2">Contact Us</h2>
            <p className="text-gray-700">
              Health Provida Technologies Ltd.<br />
              Plot 17, Step One, Aso Garden Estate, Karsana, Abuja<br />
              Email: <a href="mailto:support@healthprovida.com.ng" className="text-blue-600 hover:underline">support@healthprovida.com.ng</a><br />
              Phone: 01-229-0001
            </p>
          </section>
        </div>
      </div>
    </>
  );
};

export default NonDiscriminationPage;
