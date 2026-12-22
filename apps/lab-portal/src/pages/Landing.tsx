import { Link } from "react-router-dom";
import { ArrowRight, BadgeCheck, MapPin, Microscope, Phone, FlaskConical } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import "./onboarding.css";

const requirements = [
  [
    BadgeCheck,
    "Laboratory registration number",
    "Your official facility registration or licensing identifier.",
  ],
  [
    Phone,
    "Primary contact details",
    "Name, phone number and email for the owner, manager or administrator.",
  ],
  [
    MapPin,
    "Branches and opening hours",
    "Street address and operating hours for each active branch.",
  ],
  [
    Microscope,
    "Tests and departments",
    "Your test list and rates, regulator licence, registration certificate, owner ID and laboratory photo.",
  ],
] as const;

const workflow = [
  [
    "09:14",
    "Order received",
    "Lagoon Outpatient sends a Full Blood Count request with patient and specimen details.",
  ],
  [
    "10:02",
    "Sample collected",
    "Your team logs the EDTA sample and tracks its arrival in Haematology.",
  ],
  [
    "12:35",
    "Result ready",
    "Your scientist releases the report. The patient can share it with a booked provider.",
  ],
];

function RegisterLink() {
  return (
    <Link className="action" to="/register">
      Register your laboratory <ArrowRight size={18} />
    </Link>
  );
}
export default function Landing() {
  const { user, labId, signOut } = useAuth();
  return (
    <div className="onboard" id="top">
      <header>
        <nav className="wrap flex items-center justify-between gap-4 py-5">
          <img
            className="w-36 sm:w-48"
            src={import.meta.env.BASE_URL + "health-provida-logo.png"}
            alt="HealthProvida"
          />
          <div className="hidden lg:flex gap-7">
            <a href="#workflow">How it works</a>
            <a href="#requirements">What you’ll need</a>
            <a href="#next">Next steps</a>
          </div>
          <div className="flex items-center gap-4">
            {labId ? (
              <Link to="/dashboard">Dashboard</Link>
            ) : user ? (
              <button onClick={signOut}>Sign out</button>
            ) : (
              <Link to="/login">Staff sign in</Link>
            )}
            <div className="hidden md:block">
              <RegisterLink />
            </div>
          </div>
        </nav>
      </header>
      <main>
        <section className="wrap grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <small>For diagnostic laboratories in Nigeria</small>
            <h1 className="text-4xl sm:text-5xl xl:text-6xl">
              Join the HealthProvida <span className="text-[#006d3c]">Diagnostic Network</span>
            </h1>
            <p className="text-lg">
              Manage test orders, track samples and release private reports to patients.
            </p>
            <div className="my-7 flex flex-wrap items-center gap-5">
              <RegisterLink />
              <a href="#requirements">See what you’ll need</a>
            </div>
            <p className="text-sm">Built for laboratory owners, managers and administrators</p>
          </div>
          <div className="relative pb-6">
            <img
              className="w-full rounded-3xl object-cover h-72 sm:h-[440px]"
              src={import.meta.env.BASE_URL + "lab-scientist.png"}
              alt="Laboratory scientist working with a diagnostic analyser"
            />
            <span className="absolute bottom-0 left-5 bg-white rounded-xl p-4 shadow-md flex gap-2 items-center text-emerald-800 font-bold">
              <FlaskConical /> Onboarding open
            </span>
          </div>
        </section>
        <div className="bg-white">
          <section id="workflow" className="wrap">
            <small>Example workflow · Full Blood Count</small>
            <h2>Follow one test order from request to result</h2>
            <div className="grid md:grid-cols-3 gap-4">
              {workflow.map(([time, title, body], i) => (
                <article key={time}>
                  <small>
                    0{i + 1} · {time} WAT
                  </small>
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
          </section>
        </div>
        <section id="requirements" className="wrap grid lg:grid-cols-3 gap-8">
          <div>
            <h2>What you’ll need</h2>
            <img
              loading="lazy"
              className="rounded-xl h-44 w-full object-cover"
              src={import.meta.env.BASE_URL + "sample-rack.png"}
              alt="Labelled blood samples in a rack"
            />
          </div>
          <div className="lg:col-span-2 grid sm:grid-cols-2 gap-6">
            {requirements.map(([Icon, title, description]) => (
              <div key={title}>
                <Icon color="#006d3c" />
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            ))}
          </div>
        </section>
        <div className="bg-white">
          <section className="wrap text-center" id="next">
            <h2>What happens next</h2>
            <div className="grid md:grid-cols-3 gap-5 mb-8">
              {[
                "Complete the registration form",
                "Check your details",
                "Submit for team review",
              ].map((title, i) => (
                <div key={title}>
                  <small>Step {i + 1}</small>
                  <h3>{title}</h3>
                </div>
              ))}
            </div>
            <RegisterLink />
          </section>
        </div>
      </main>
      <footer className="wrap py-7 flex flex-wrap justify-between gap-4">
        HealthProvida Diagnostic Network · Nigeria{" "}
        <a href="mailto:laboratories@healthprovida.ng">Contact support</a>
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  );
}
