import { useState } from "react";
import { useNavigate } from "react-router-dom";
export default function Landing() {
  const base = import.meta.env.BASE_URL;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <div
      className="imaging-public"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <header className="sticky top-0 z-40 bg-img-surface border-b border-img-outline">
        <div className="max-w-[1248px] mx-auto px-gutter-lg h-20 flex items-center justify-between gap-gutter-lg">
          <a
            href="#top"
            className="flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 rounded-sm"
          >
            <img
              src={base + "health-provida-logo.png"}
              alt="Health Provida"
              className="h-8 sm:h-9 w-auto object-contain"
            />
          </a>

          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-gutter-xl"
          >
            <a
              href="#why-health-provida"
              className="font-label text-label-lg text-img-on-surface hover:text-img-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 rounded-sm py-gutter-xs transition-colors duration-state-change ease-state-change"
            >
              <span className="text-label-lg">Why Health Provida</span>
            </a>
            <a
              href="#how-it-works"
              className="font-label text-label-lg text-img-on-surface hover:text-img-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 rounded-sm py-gutter-xs transition-colors duration-state-change ease-state-change"
            >
              <span className="text-label-lg">How It Works</span>
            </a>
            <a
              href="#imaging-services"
              className="font-label text-label-lg text-img-on-surface hover:text-img-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 rounded-sm py-gutter-xs transition-colors duration-state-change ease-state-change"
            >
              <span className="text-label-lg">Imaging Services</span>
            </a>
            <a
              href="#faqs"
              className="font-label text-label-lg text-img-on-surface hover:text-img-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 rounded-sm py-gutter-xs transition-colors duration-state-change ease-state-change"
            >
              <span className="text-label-lg">FAQs</span>
            </a>
          </nav>

          <div className="hidden lg:flex items-center gap-gutter-md shrink-0">
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded border border-img-outline-strong bg-img-surface text-img-primary font-label hover:bg-img-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change"
            >
              <span className="text-label-lg">Sign In</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/register")}
              className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-img-primary text-img-on-primary font-label hover:bg-img-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change"
            >
              <span className="text-label-lg">Join as an Imaging Center</span>
            </button>
          </div>

          <div className="flex lg:hidden items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate("/register")}
              className="inline-flex items-center justify-center min-h-[44px] px-gutter-md py-gutter-xs rounded bg-img-primary text-img-on-primary font-label hover:bg-img-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change"
            >
              <span className="text-label-md">Join</span>
            </button>
            <button
              onClick={() => setOpen(true)}
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={open}
              aria-controls="mobile-nav-drawer"
              className="inline-flex items-center justify-center w-11 h-11 rounded border border-img-outline bg-img-surface text-img-on-surface hover:bg-img-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                menu
              </span>
            </button>
          </div>
        </div>
      </header>

      <div
        id="mobile-nav-drawer"
        className="fixed inset-0 z-50 bg-img-on-surface/40 lg:hidden overflow-auto"
        hidden={!open}
        onClick={() => setOpen(false)}
      >
        <div className="ml-auto w-full max-w-xs min-h-dvh bg-img-surface border-l border-img-outline p-gutter-lg flex flex-col justify-between">
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between border-b border-img-outline pb-gutter-md">
              <img
                src={base + "health-provida-logo.png"}
                alt="Health Provida"
                className="h-7 w-auto object-contain"
              />
              <button
                onClick={() => setOpen(false)}
                type="button"
                aria-label="Close navigation menu"
                className="inline-flex items-center justify-center w-11 h-11 rounded border border-img-outline bg-img-surface text-img-on-surface hover:bg-img-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
            <nav aria-label="Mobile Navigation" className="flex flex-col gap-gutter-sm">
              <a
                href="#why-health-provida"
                className="mobile-nav-link min-h-[44px] flex items-center px-gutter-sm rounded font-label text-label-lg text-img-on-surface hover:bg-img-surface-muted"
              >
                Why Health Provida
              </a>
              <a
                href="#how-it-works"
                className="mobile-nav-link min-h-[44px] flex items-center px-gutter-sm rounded font-label text-label-lg text-img-on-surface hover:bg-img-surface-muted"
              >
                How It Works
              </a>
              <a
                href="#imaging-services"
                className="mobile-nav-link min-h-[44px] flex items-center px-gutter-sm rounded font-label text-label-lg text-img-on-surface hover:bg-img-surface-muted"
              >
                Imaging Services
              </a>
              <a
                href="#faqs"
                className="mobile-nav-link min-h-[44px] flex items-center px-gutter-sm rounded font-label text-label-lg text-img-on-surface hover:bg-img-surface-muted"
              >
                FAQs
              </a>
            </nav>
          </div>
          <div className="flex flex-col gap-gutter-sm pt-gutter-lg border-t border-img-outline">
            <button
              type="button"
              onClick={() => navigate("/login")}
              className="w-full min-h-[44px] rounded border border-img-outline-strong bg-img-surface text-img-primary font-label text-label-lg"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate("/register")}
              className="w-full min-h-[44px] rounded bg-img-primary text-img-on-primary font-label text-label-lg"
            >
              Join as an Imaging Center
            </button>
          </div>
        </div>
      </div>

      <main id="top" className="flex-1">
        <section className="bg-img-surface py-section-sm lg:py-section-md border-b border-img-outline">
          <div className="max-w-[1248px] mx-auto px-gutter-lg">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl lg:gap-gutter-xl items-center">
              <div className="lg:col-span-6 flex flex-col items-start gap-gutter-lg">
                <span
                  role="status"
                  className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-img-primary-container text-img-on-primary-container border border-img-outline"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    radiology
                  </span>
                  <span className="font-label text-label-sm">
                    HEALTH PROVIDA FOR IMAGING CENTERS
                  </span>
                </span>

                <h1 className="font-display text-display-lg-mobile md:text-display-lg text-img-on-surface text-balance">
                  Connect More Patients to Your{" "}
                  <span className="text-img-primary">Imaging Services.</span>
                </h1>

                <p className="font-body text-body-lg text-img-text-secondary max-w-prose text-pretty">
                  Join Health Provida’s verified healthcare network and make it easier for patients
                  to discover your imaging center, explore your services and book their scans
                  online.
                </p>

                <div className="flex flex-wrap items-center gap-gutter-md w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => navigate("/register")}
                    className="inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-xl py-gutter-sm rounded bg-img-primary text-img-on-primary font-label hover:bg-img-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change w-full sm:w-auto"
                  >
                    <span className="text-label-lg">Register Your Imaging Center</span>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>

                  <a
                    href="#how-it-works"
                    className="inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg py-gutter-sm rounded border border-img-outline-strong bg-img-surface text-img-primary font-label hover:bg-img-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change w-full sm:w-auto"
                  >
                    <span className="text-label-lg">See How It Works</span>
                  </a>
                </div>

                <ul className="flex flex-wrap items-center gap-x-gutter-lg gap-y-gutter-sm pt-gutter-xs text-img-text-secondary">
                  <li className="flex items-center gap-gutter-xs">
                    <span
                      className="material-symbols-outlined text-img-primary text-[18px]"
                      aria-hidden="true"
                    >
                      verified_user
                    </span>
                    <span className="font-body text-body-sm">Verified provider network.</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs">
                    <span
                      className="material-symbols-outlined text-img-primary text-[18px]"
                      aria-hidden="true"
                    >
                      event_available
                    </span>
                    <span className="font-body text-body-sm">Convenient online scan booking.</span>
                  </li>
                  <li className="flex items-center gap-gutter-xs">
                    <span
                      className="material-symbols-outlined text-img-primary text-[18px]"
                      aria-hidden="true"
                    >
                      support_agent
                    </span>
                    <span className="font-body text-body-sm">Dedicated provider support.</span>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-6 relative">
                <div className="relative rounded-lg overflow-hidden border border-img-outline bg-img-surface-muted">
                  <img
                    src={base + "radiographer.png"}
                    alt="Nigerian radiographer standing beside a modern MRI diagnostic scanner inside a clean imaging center"
                    className="w-full h-[380px] md:h-[460px] object-cover object-center"
                  />
                </div>

                <div className="hidden sm:flex items-center gap-gutter-sm bg-img-surface border border-img-outline rounded-md px-gutter-md py-gutter-sm shadow-sm absolute top-gutter-md left-gutter-md">
                  <div className="w-9 h-9 rounded-full bg-img-primary-container text-img-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      verified
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-img-on-surface">
                      Verified Provider Profile
                    </span>
                    <span className="font-body text-body-sm text-img-text-secondary">
                      Illustrative interface preview
                    </span>
                  </div>
                </div>

                <div className="mt-gutter-md sm:mt-0 sm:absolute sm:bottom-gutter-md sm:right-gutter-md bg-img-surface border border-img-outline rounded-md p-gutter-md shadow-sm sm:max-w-[290px] w-full">
                  <div className="flex items-center justify-between gap-gutter-sm mb-gutter-xs">
                    <span className="font-label text-label-sm text-img-text-muted uppercase">
                      Illustrative Preview
                    </span>
                    <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full bg-img-primary-container text-img-primary font-label text-label-sm">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        check_circle
                      </span>
                      <span>Confirmed</span>
                    </span>
                  </div>
                  <p className="font-title text-title-md text-img-on-surface">Brain MRI Scan</p>
                  <p className="font-body text-body-sm text-img-text-secondary">
                    Tomorrow, 10:30 AM • Online Booking
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="why-health-provida" className="bg-img-surface py-section-md lg:py-section-lg">
          <div className="max-w-[1248px] mx-auto px-gutter-lg">
            <div className="max-w-2xl mb-section-sm">
              <span className="font-label text-label-sm text-img-primary uppercase tracking-wider block mb-gutter-sm">
                BUILT FOR IMAGING PROVIDERS
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-surface text-balance mb-gutter-md">
                More Visibility. Simpler Operations. Better Patient Access.
              </h2>
              <p className="font-body text-body-lg text-img-text-secondary text-pretty">
                Health Provida gives imaging centers the digital tools to connect with patients and
                manage their services more efficiently.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
              <article className="h-full flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface hover:border-img-primary transition-colors duration-state-change ease-state-change">
                <div className="w-11 h-11 rounded bg-img-primary-container text-img-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    travel_explore
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-img-on-surface">
                  Reach more patients
                </h3>
                <p className="font-body text-body-md text-img-text-secondary">
                  Make your imaging center discoverable to patients actively searching for
                  diagnostic imaging services.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface hover:border-img-primary transition-colors duration-state-change ease-state-change">
                <div className="w-11 h-11 rounded bg-img-primary-container text-img-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    event_available
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-img-on-surface">
                  Receive online scan bookings
                </h3>
                <p className="font-body text-body-md text-img-text-secondary">
                  Allow patients to book available scan appointments directly through your Health
                  Provida profile.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface hover:border-img-primary transition-colors duration-state-change ease-state-change">
                <div className="w-11 h-11 rounded bg-img-primary-container text-img-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    calendar_month
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-img-on-surface">
                  Manage your availability
                </h3>
                <p className="font-body text-body-md text-img-text-secondary">
                  Organize operating hours, scan schedules and appointment availability across your
                  branches.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface hover:border-img-primary transition-colors duration-state-change ease-state-change">
                <div className="w-11 h-11 rounded bg-img-primary-container text-img-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    radiology
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-img-on-surface">
                  Showcase your imaging services
                </h3>
                <p className="font-body text-body-md text-img-text-secondary">
                  Display your imaging modalities, service prices and relevant preparation
                  information in one place.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface hover:border-img-primary transition-colors duration-state-change ease-state-change">
                <div className="w-11 h-11 rounded bg-img-primary-container text-img-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    verified_user
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-img-on-surface">
                  Build patient trust
                </h3>
                <p className="font-body text-body-md text-img-text-secondary">
                  Establish credibility through a verified provider profile that helps patients make
                  informed healthcare decisions.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface hover:border-img-primary transition-colors duration-state-change ease-state-change">
                <div className="w-11 h-11 rounded bg-img-primary-container text-img-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    hub
                  </span>
                </div>
                <h3 className="font-title text-title-lg text-img-on-surface">
                  Simplify patient coordination
                </h3>
                <p className="font-body text-body-md text-img-text-secondary">
                  Manage bookings, communicate appointment updates and coordinate diagnostic
                  services from a centralized provider experience.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section
          id="imaging-services"
          className="bg-img-surface-muted py-section-md lg:py-section-lg border-y border-img-outline"
        >
          <div className="max-w-[1248px] mx-auto px-gutter-lg">
            <div className="max-w-2xl mb-section-sm">
              <span className="font-label text-label-sm text-img-primary uppercase tracking-wider block mb-gutter-sm">
                YOUR SERVICES, MADE DISCOVERABLE
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-surface-muted text-balance mb-gutter-md">
                Built for a Wide Range of Imaging Services.
              </h2>
              <p className="font-body text-body-lg text-img-text-secondary text-pretty">
                Whether you operate a specialized imaging practice or a multi-modality diagnostic
                center, Health Provida helps patients discover the services you provide.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    radiology
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">MRI Scans</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Magnetic resonance imaging for detailed diagnostic assessment.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    scanner
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">CT Scans</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Cross-sectional imaging for a range of clinical investigations.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    rib_cage
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">Digital X-Rays</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  High-resolution radiographic imaging for bone and chest assessments.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    circle
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">Ultrasound</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Diagnostic ultrasound and specialized sonography services.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    medical_information
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">Mammography</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Breast imaging and screening services.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    monitor_heart
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">Doppler Ultrasound</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Vascular blood flow and circulation assessment.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    visibility
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">Fluoroscopy</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Real-time dynamic X-ray imaging for guided clinical procedures.
                </p>
              </article>

              <article className="h-full flex flex-col gap-gutter-sm p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="w-10 h-10 rounded bg-img-primary-container text-img-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    orthopedics
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">Bone Density Scans</h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  DEXA scanning for bone mineral density evaluation.
                </p>
              </article>
            </div>

            <p className="font-body text-body-md text-img-text-secondary mt-gutter-xl text-center">
              Offer specialized imaging services? You can configure your available services during
              onboarding.
            </p>
          </div>
        </section>

        <section id="how-it-works" className="bg-img-surface py-section-md lg:py-section-lg">
          <div className="max-w-[1248px] mx-auto px-gutter-lg">
            <div className="max-w-2xl mb-section-sm">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-surface text-balance mb-gutter-md">
                Getting Started Is Simple.
              </h2>
              <p className="font-body text-body-lg text-img-text-secondary text-pretty">
                Join our healthcare network through a straightforward registration and verification
                process.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-gutter-lg relative">
              <div className="relative flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-img-primary-container text-img-primary border border-img-outline font-label text-label-sm">
                    01
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px]"
                    aria-hidden="true"
                  >
                    person_add
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">
                  Create your provider account
                </h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Sign in or create an account to begin registering your imaging center.
                </p>
              </div>

              <div className="relative flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-img-primary-container text-img-primary border border-img-outline font-label text-label-sm">
                    02
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px]"
                    aria-hidden="true"
                  >
                    domain_add
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">
                  Complete your imaging center profile
                </h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Provide your organization details, branch information, imaging services and
                  operating hours.
                </p>
              </div>

              <div className="relative flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-img-primary-container text-img-primary border border-img-outline font-label text-label-sm">
                    03
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px]"
                    aria-hidden="true"
                  >
                    fact_check
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">
                  Complete verification
                </h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Submit the required documentation and work with our verification team to complete
                  the review process.
                </p>
              </div>

              <div className="relative flex flex-col gap-gutter-md p-gutter-lg rounded-md border border-img-outline bg-img-surface-muted">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-img-secondary text-img-on-secondary font-label text-label-sm">
                    04
                  </span>
                  <span
                    className="material-symbols-outlined text-img-secondary text-[22px]"
                    aria-hidden="true"
                  >
                    public
                  </span>
                </div>
                <h3 className="font-title text-title-md text-img-on-surface">
                  Go live and receive bookings
                </h3>
                <p className="font-body text-body-sm text-img-text-secondary">
                  Once approved, your imaging center can become discoverable and receive patient
                  bookings through Health Provida.
                </p>
              </div>
            </div>

            <div className="mt-gutter-xl flex justify-start">
              <button
                type="button"
                onClick={() => navigate("/register")}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-xl py-gutter-sm rounded bg-img-primary text-img-on-primary font-label hover:bg-img-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change"
              >
                <span className="text-label-lg">Start Your Registration</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </div>
          </div>
        </section>

        <section className="bg-img-surface-secondary py-section-md lg:py-section-lg border-y border-img-outline">
          <div className="max-w-[1248px] mx-auto px-gutter-lg">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
              <div className="lg:col-span-5 flex flex-col gap-gutter-md">
                <span className="font-label text-label-sm text-img-primary uppercase tracking-wider">
                  YOUR IMAGING CENTER, CONNECTED
                </span>
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-surface-secondary text-balance">
                  Manage Your Imaging Services in One Place.
                </h2>
                <p className="font-body text-body-lg text-img-text-secondary text-pretty">
                  Stay organized with a provider experience designed to simplify your day-to-day
                  diagnostic imaging operations.
                </p>
                <ul className="flex flex-col gap-gutter-sm pt-gutter-xs">
                  <li className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Manage incoming scan appointments.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Configure imaging services and prices.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Set appointment availability.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Manage multiple branches.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Track booking activity.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Coordinate diagnostic report delivery where supported.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      View provider performance and payout information.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-7">
                <div className="rounded-lg border border-img-outline bg-img-surface overflow-hidden shadow-sm">
                  <div className="bg-img-surface-muted border-b border-img-outline px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md">
                    <div className="flex items-center gap-gutter-xs">
                      <span className="w-2.5 h-2.5 rounded-full bg-img-outline-strong"></span>
                      <span className="w-2.5 h-2.5 rounded-full bg-img-outline-strong"></span>
                      <span className="w-2.5 h-2.5 rounded-full bg-img-outline-strong"></span>
                    </div>
                    <div className="px-gutter-md py-1 rounded bg-img-surface border border-img-outline text-img-text-muted font-label text-label-sm">
                      provider.healthprovida.com • Illustrative Preview
                    </div>
                    <span className="font-label text-label-sm text-img-primary">
                      Imaging Portal
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12">
                    <aside className="md:col-span-4 bg-img-surface-secondary border-b md:border-b-0 md:border-r border-img-outline p-gutter-md flex flex-col gap-gutter-md">
                      <div className="flex items-center gap-gutter-sm pb-gutter-sm border-b border-img-outline">
                        <img
                          src={base + "favicon.png"}
                          alt="Health Provida icon"
                          className="w-7 h-7 object-contain"
                        />
                        <div className="flex flex-col">
                          <span className="font-label text-label-md text-img-on-surface">
                            Crestview Imaging
                          </span>
                          <span className="font-body text-body-sm text-img-text-secondary">
                            Provider Portal
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded bg-img-primary text-img-on-primary font-label text-label-md">
                          <span
                            className="material-symbols-outlined text-[18px]"
                            aria-hidden="true"
                          >
                            calendar_today
                          </span>
                          <span>Scan Appointments</span>
                        </div>
                        <div className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded text-img-text-secondary font-label text-label-md">
                          <span
                            className="material-symbols-outlined text-[18px]"
                            aria-hidden="true"
                          >
                            radiology
                          </span>
                          <span>Imaging Services</span>
                        </div>
                        <div className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded text-img-text-secondary font-label text-label-md">
                          <span
                            className="material-symbols-outlined text-[18px]"
                            aria-hidden="true"
                          >
                            schedule
                          </span>
                          <span>Availability</span>
                        </div>
                        <div className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded text-img-text-secondary font-label text-label-md">
                          <span
                            className="material-symbols-outlined text-[18px]"
                            aria-hidden="true"
                          >
                            location_on
                          </span>
                          <span>Branches</span>
                        </div>
                      </div>

                      <div className="mt-auto pt-gutter-sm border-t border-img-outline flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-img-text-muted uppercase">
                          Modality Status
                        </span>
                        <div className="flex items-center justify-between text-body-sm">
                          <span className="text-img-on-surface">MRI &amp; CT Suite</span>
                          <span className="inline-flex items-center gap-1 text-img-primary font-label text-label-sm">
                            <span
                              className="material-symbols-outlined text-[14px]"
                              aria-hidden="true"
                            >
                              check_circle
                            </span>
                            Open
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-body-sm">
                          <span className="text-img-on-surface">Ultrasound</span>
                          <span className="inline-flex items-center gap-1 text-img-primary font-label text-label-sm">
                            <span
                              className="material-symbols-outlined text-[14px]"
                              aria-hidden="true"
                            >
                              check_circle
                            </span>
                            Open
                          </span>
                        </div>
                      </div>
                    </aside>

                    <div className="md:col-span-8 p-gutter-md flex flex-col gap-gutter-md bg-img-surface">
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-img-outline pb-gutter-sm">
                        <div>
                          <h3 className="font-title text-title-md text-img-on-surface">
                            Upcoming Scan Appointments
                          </h3>
                          <p className="font-body text-body-sm text-img-text-secondary">
                            Example schedule view
                          </p>
                        </div>
                        <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded border border-img-outline bg-img-surface-secondary font-label text-label-sm text-img-on-surface">
                          <span
                            className="material-symbols-outlined text-[16px] text-img-primary"
                            aria-hidden="true"
                          >
                            apartment
                          </span>
                          <span>Victoria Island Branch</span>
                          <span
                            className="material-symbols-outlined text-[16px]"
                            aria-hidden="true"
                          >
                            expand_more
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-gutter-sm">
                        <div className="flex flex-wrap items-center justify-between gap-gutter-sm p-gutter-sm rounded border border-img-outline bg-img-surface-secondary">
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-img-on-surface">
                              Chinedu Okafor
                            </span>
                            <span className="font-body text-body-sm text-img-text-secondary">
                              09:30 AM • Lumbar Spine MRI
                            </span>
                          </div>
                          <div className="flex items-center gap-gutter-xs">
                            <span className="px-gutter-sm py-0.5 rounded bg-img-surface border border-img-outline font-label text-label-sm text-img-on-surface">
                              MRI
                            </span>
                            <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-img-primary-container text-img-primary font-label text-label-sm">
                              <span
                                className="material-symbols-outlined text-[14px]"
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                              Confirmed
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-gutter-sm p-gutter-sm rounded border border-img-outline bg-img-surface">
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-img-on-surface">
                              Amina Bello
                            </span>
                            <span className="font-body text-body-sm text-img-text-secondary">
                              11:00 AM • Chest CT Scan
                            </span>
                          </div>
                          <div className="flex items-center gap-gutter-xs">
                            <span className="px-gutter-sm py-0.5 rounded bg-img-surface-secondary border border-img-outline font-label text-label-sm text-img-on-surface">
                              CT Scan
                            </span>
                            <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-img-primary-container text-img-primary font-label text-label-sm">
                              <span
                                className="material-symbols-outlined text-[14px]"
                                aria-hidden="true"
                              >
                                schedule
                              </span>
                              Scheduled
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-gutter-sm p-gutter-sm rounded border border-img-outline bg-img-surface">
                          <div className="flex flex-col">
                            <span className="font-label text-label-md text-img-on-surface">
                              Tunde Adeyemi
                            </span>
                            <span className="font-body text-body-sm text-img-text-secondary">
                              01:15 PM • Abdominal Ultrasound
                            </span>
                          </div>
                          <div className="flex items-center gap-gutter-xs">
                            <span className="px-gutter-sm py-0.5 rounded bg-img-surface-secondary border border-img-outline font-label text-label-sm text-img-on-surface">
                              Ultrasound
                            </span>
                            <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-img-primary-container text-img-primary font-label text-label-sm">
                              <span
                                className="material-symbols-outlined text-[14px]"
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                              Confirmed
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="rounded border border-img-outline bg-img-surface-muted p-gutter-sm flex items-center justify-between gap-gutter-sm">
                        <span className="font-label text-label-sm text-img-on-surface">
                          This Week
                        </span>
                        <div className="flex items-center gap-gutter-xs font-label text-label-sm tabular-nums">
                          <span className="px-2 py-1 rounded bg-img-primary text-img-on-primary">
                            Mon 21
                          </span>
                          <span className="px-2 py-1 rounded bg-img-surface text-img-on-surface border border-img-outline">
                            Tue 22
                          </span>
                          <span className="px-2 py-1 rounded bg-img-surface text-img-on-surface border border-img-outline">
                            Wed 23
                          </span>
                          <span className="px-2 py-1 rounded bg-img-surface text-img-on-surface border border-img-outline">
                            Thu 24
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-img-surface py-section-md lg:py-section-lg">
          <div className="max-w-[1248px] mx-auto px-gutter-lg">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
              <div className="lg:col-span-6">
                <div className="rounded-lg overflow-hidden border border-img-outline bg-img-surface-muted">
                  <img
                    src={base + "verification.png"}
                    alt="Nigerian radiology facility administrator reviewing verification documentation on a tablet"
                    className="w-full h-[360px] md:h-[440px] object-cover object-center"
                  />
                </div>
              </div>

              <div className="lg:col-span-6 flex flex-col gap-gutter-md">
                <span className="font-label text-label-sm text-img-primary uppercase tracking-wider">
                  TRUST IS AT THE CENTER
                </span>
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-surface text-balance">
                  Join a Network Built on Verified Healthcare.
                </h2>
                <p className="font-body text-body-lg text-img-text-secondary text-pretty">
                  Health Provida verifies healthcare providers before making their profiles publicly
                  discoverable, helping patients connect with facilities they can make informed
                  decisions about.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-xs">
                  <div className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface-secondary">
                    <span
                      className="material-symbols-outlined text-img-primary text-[22px] shrink-0"
                      aria-hidden="true"
                    >
                      description
                    </span>
                    <span className="font-body text-body-sm text-img-on-surface">
                      Facility registration and licensing review.
                    </span>
                  </div>
                  <div className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface-secondary">
                    <span
                      className="material-symbols-outlined text-img-primary text-[22px] shrink-0"
                      aria-hidden="true"
                    >
                      badge
                    </span>
                    <span className="font-body text-body-sm text-img-on-surface">
                      Authorized representative verification.
                    </span>
                  </div>
                  <div className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface-secondary">
                    <span
                      className="material-symbols-outlined text-img-primary text-[22px] shrink-0"
                      aria-hidden="true"
                    >
                      apartment
                    </span>
                    <span className="font-body text-body-sm text-img-on-surface">
                      Facility assessment and site verification.
                    </span>
                  </div>
                  <div className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface-secondary">
                    <span
                      className="material-symbols-outlined text-img-primary text-[22px] shrink-0"
                      aria-hidden="true"
                    >
                      shield
                    </span>
                    <span className="font-body text-body-sm text-img-on-surface">
                      Secure handling of provider and patient information.
                    </span>
                  </div>
                </div>

                <div className="mt-gutter-xs p-gutter-lg rounded-md border border-img-outline bg-img-primary-container flex items-start gap-gutter-md">
                  <span
                    className="material-symbols-outlined text-img-primary text-[24px] shrink-0 mt-0.5"
                    aria-hidden="true"
                  >
                    verified_user
                  </span>
                  <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-md text-img-on-primary-container">
                      Verified before visible.
                    </h3>
                    <p className="font-body text-body-sm text-img-on-primary-container">
                      Your imaging center will become publicly discoverable only after the required
                      verification and approval process has been completed.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="bg-img-surface-muted py-section-md lg:py-section-lg border-y border-img-outline">
          <div className="max-w-[1248px] mx-auto px-gutter-lg">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
              <div className="lg:col-span-7 flex flex-col gap-gutter-md">
                <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-surface-muted text-balance">
                  What You’ll Need to Get Started.
                </h2>
                <p className="font-body text-body-lg text-img-text-secondary text-pretty">
                  Have your basic facility information and relevant documentation ready to make
                  onboarding easier.
                </p>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm">
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Imaging center name and registration information.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Authorized representative’s contact details.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Branch addresses and operating hours.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Relevant facility licenses and registration documents.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Imaging modalities and services offered.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Service pricing information.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Facility photographs.
                    </span>
                  </li>
                  <li className="flex items-start gap-gutter-sm p-gutter-md rounded-md border border-img-outline bg-img-surface">
                    <span
                      className="material-symbols-outlined text-img-primary text-[20px] shrink-0 mt-0.5"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                    <span className="font-body text-body-md text-img-on-surface">
                      Additional documentation required for verification.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="lg:col-span-5 lg:pt-gutter-xl">
                <article className="flex flex-col justify-between gap-gutter-lg p-gutter-xl rounded-md border border-img-outline bg-img-surface">
                  <div className="flex flex-col gap-gutter-sm">
                    <div className="w-11 h-11 rounded bg-img-primary-container text-img-primary flex items-center justify-center mb-gutter-xs">
                      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                        bookmark_added
                      </span>
                    </div>
                    <h3 className="font-headline text-headline-md text-img-on-surface">
                      Not everything needs to be completed at once.
                    </h3>
                    <p className="font-body text-body-md text-img-text-secondary">
                      Save your progress and return to complete outstanding information when you are
                      ready.
                    </p>
                  </div>
                  <footer>
                    <button
                      type="button"
                      onClick={() => navigate("/register")}
                      className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg py-gutter-sm rounded bg-img-primary text-img-on-primary font-label hover:bg-img-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-offset-2 transition-colors duration-state-change ease-state-change"
                    >
                      <span className="text-label-lg">Begin Registration</span>
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        arrow_forward
                      </span>
                    </button>
                  </footer>
                </article>
              </div>
            </div>
          </div>
        </section>

        <section id="faqs" className="bg-img-surface py-section-md lg:py-section-lg">
          <div className="max-w-3xl mx-auto px-gutter-lg">
            <div className="text-center mb-section-sm">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-surface text-balance">
                Frequently Asked Questions.
              </h2>
            </div>

            <div className="flex flex-col gap-gutter-md">
              <details
                open
                className="group rounded-md border border-img-outline bg-img-surface overflow-hidden"
              >
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    Who can register as an imaging center?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    Registered diagnostic imaging facilities and authorized representatives of
                    eligible healthcare organizations can apply to join Health Provida.
                  </p>
                </div>
              </details>

              <details className="group rounded-md border border-img-outline bg-img-surface overflow-hidden">
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    What imaging services can I list?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    You can configure the imaging modalities and diagnostic services offered by your
                    facility, including services such as MRI, CT, X-ray and ultrasound, where
                    applicable.
                  </p>
                </div>
              </details>

              <details className="group rounded-md border border-img-outline bg-img-surface overflow-hidden">
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    Can I register multiple branches?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    Yes. You can provide information for your main branch and additional locations,
                    including their addresses and operating hours.
                  </p>
                </div>
              </details>

              <details className="group rounded-md border border-img-outline bg-img-surface overflow-hidden">
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    How will patients book scans?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    Patients will be able to discover your approved imaging center, select available
                    services and book eligible appointment slots online.
                  </p>
                </div>
              </details>

              <details className="group rounded-md border border-img-outline bg-img-surface overflow-hidden">
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    Will my imaging center become visible immediately after registration?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    No. Your application must complete the required verification and approval
                    process before your profile becomes publicly discoverable.
                  </p>
                </div>
              </details>

              <details className="group rounded-md border border-img-outline bg-img-surface overflow-hidden">
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    Can I update my imaging services and prices?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    Approved providers can manage their service information and pricing through the
                    provider experience, subject to applicable platform requirements.
                  </p>
                </div>
              </details>

              <details className="group rounded-md border border-img-outline bg-img-surface overflow-hidden">
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    Can I save my registration and finish it later?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    Yes. You can save your progress and return to complete your application.
                  </p>
                </div>
              </details>

              <details className="group rounded-md border border-img-outline bg-img-surface overflow-hidden">
                <summary className="flex items-center justify-between gap-gutter-md px-gutter-lg py-gutter-md min-h-[56px] cursor-pointer list-none hover:bg-img-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-primary focus-visible:ring-inset transition-colors duration-state-change ease-state-change">
                  <span className="font-title text-title-md text-img-on-surface">
                    How do I get help with registration?
                  </span>
                  <span
                    className="material-symbols-outlined text-img-primary text-[22px] shrink-0 transition-transform duration-state-change group-open:rotate-180"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </summary>
                <div className="px-gutter-lg pb-gutter-lg pt-gutter-sm border-t border-img-outline">
                  <p className="font-body text-body-md text-img-text-secondary">
                    You can contact the Health Provida provider support team for assistance during
                    registration and verification.
                  </p>
                </div>
              </details>
            </div>
          </div>
        </section>

        <section className="relative bg-img-primary-deep text-img-on-primary-deep py-section-md lg:py-section-lg overflow-hidden">
          <img
            src={base + "favicon.png"}
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute -right-16 -bottom-16 w-80 h-80 opacity-10 object-contain"
          />
          <div className="relative z-10 max-w-3xl mx-auto px-gutter-lg text-center flex flex-col items-center gap-gutter-lg">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-img-on-primary-deep text-balance">
              Make Your Imaging Services More Accessible.
            </h2>
            <p className="font-body text-body-lg text-img-primary-container max-w-prose text-pretty">
              Join Health Provida’s healthcare network and help more patients discover, access and
              book the diagnostic imaging services they need.
            </p>
            <div className="flex flex-col sm:flex-row items-center gap-gutter-md pt-gutter-xs">
              <button
                type="button"
                onClick={() => navigate("/register")}
                className="inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-xl py-gutter-sm rounded bg-img-surface text-img-primary font-label hover:bg-img-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-surface focus-visible:ring-offset-2 focus-visible:ring-offset-primary-deep transition-colors duration-state-change ease-state-change"
              >
                <span>Register Your Imaging Center</span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="inline-flex items-center justify-center min-h-[48px] px-gutter-lg py-gutter-sm rounded text-img-on-primary-deep underline underline-offset-4 hover:text-img-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-img-surface transition-colors duration-state-change ease-state-change font-label"
              >
                <span>Already registered? Sign in</span>
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-img-surface border-t border-img-outline py-section-sm lg:py-section-md">
        <div className="max-w-[1248px] mx-auto px-gutter-lg">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-gutter-xl pb-section-sm border-b border-img-outline">
            <div className="lg:col-span-4 flex flex-col gap-gutter-md">
              <img
                src={base + "health-provida-logo.png"}
                alt="Health Provida"
                className="h-8 w-auto object-contain self-start"
              />
              <p className="font-body text-body-sm text-img-text-secondary max-w-xs">
                Connecting patients with verified healthcare providers and making healthcare more
                accessible.
              </p>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-gutter-sm">
              <h3 className="font-label text-label-md text-img-on-surface">Platform</h3>
              <ul className="flex flex-col gap-gutter-xs">
                <li>
                  <a
                    href="/search"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Find a Provider
                  </a>
                </li>
                <li>
                  <a
                    href="#imaging-services"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Imaging Centers
                  </a>
                </li>
                <li>
                  <a
                    href="/search"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Laboratories
                  </a>
                </li>
                <li>
                  <a
                    href="/search"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Healthcare Facilities
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-gutter-sm">
              <h3 className="font-label text-label-md text-img-on-surface">For Providers</h3>
              <ul className="flex flex-col gap-gutter-xs">
                <li>
                  <a
                    href="/join-provider"
                    className="text-body-sm text-img-text-secondary hover:text-img-primary"
                  >
                    Join as a Provider
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate("/register")}
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 text-left"
                  >
                    Register an Imaging Center
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate("/login")}
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 text-left"
                  >
                    Provider Sign In
                  </button>
                </li>
                <li>
                  <a
                    href="/contact"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Provider Support
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-gutter-sm">
              <h3 className="font-label text-label-md text-img-on-surface">Company</h3>
              <ul className="flex flex-col gap-gutter-xs">
                <li>
                  <a
                    href="#why-health-provida"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    About Health Provida
                  </a>
                </li>
                <li>
                  <a
                    href="/contact"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Contact
                  </a>
                </li>
                <li>
                  <a
                    href="#faqs"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    FAQs
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2 flex flex-col gap-gutter-sm">
              <h3 className="font-label text-label-md text-img-on-surface">Legal</h3>
              <ul className="flex flex-col gap-gutter-xs">
                <li>
                  <a
                    href="/privacy"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    className="font-body text-body-sm text-img-text-secondary hover:text-img-primary py-1 inline-block"
                  >
                    Terms of Service
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-sm">
            <p className="font-body text-body-sm text-img-text-muted">
              © 2026 Health Provida. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
