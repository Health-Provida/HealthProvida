import {
  branch,
  catalog,
  type Application,
  type Branch,
  type Service,
} from "../../../../supabase/functions/imaging-registration/model";
import { useState } from "react";
import { Plus, Trash2, MapPin } from "lucide-react";

type Props = { a: Application; patch: (changes: Partial<Application>) => void };
function Field({
  label,
  value,
  change,
  type = "text",
  required = false,
  options,
  ...attrs
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  type?: string;
  required?: boolean;
  options?: string[];
  min?: number;
  max?: number;
  step?: string;
  placeholder?: string;
}) {
  return (
    <label>
      {label}
      {required && <span className="text-red-700"> *</span>}
      {options ? (
        <select required={required} value={value} onChange={(e) => change(e.target.value)}>
          <option value="">Select…</option>
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : (
        <input
          {...attrs}
          type={type}
          required={required}
          maxLength={250}
          value={value}
          onChange={(e) => change(e.target.value)}
        />
      )}
    </label>
  );
}
export function Organization({ a, patch }: Props) {
  return (
    <>
      <section>
        <h2>Organization details</h2>
        <div className="reg-grid">
          <Field
            label="Imaging center name"
            required
            value={a.name}
            change={(name) => patch({ name })}
          />
          <Field
            label="Registration number"
            required
            value={a.number}
            change={(number) => patch({ number })}
          />
          <Field
            label="Imaging center type"
            options={[
              "Independent Imaging Center",
              "Multi-specialty Diagnostic Center",
              "Hospital-based Imaging Center",
              "Specialist Radiology Center",
              "Women’s Imaging Center",
              "Other",
            ]}
            value={a.type}
            change={(type) => patch({ type })}
          />
          <Field
            label="Website"
            type="url"
            placeholder="https://"
            value={a.website}
            change={(website) => patch({ website })}
          />
          {a.type === "Other" && (
            <Field
              label="Specify imaging center type"
              required
              value={a.otherType}
              change={(otherType) => patch({ otherType })}
            />
          )}
        </div>
      </section>
      <section>
        <h2>Primary contact details</h2>
        <div className="reg-grid">
          <Field
            label="Primary contact name"
            required
            value={a.contact}
            change={(contact) => patch({ contact })}
          />
          <Field label="Role or designation" value={a.role} change={(role) => patch({ role })} />
          <Field
            label="Contact email"
            type="email"
            required
            value={a.email}
            change={(email) => patch({ email })}
          />
          <Field
            label="Contact phone"
            type="tel"
            placeholder="+234"
            required
            value={a.phone}
            change={(phone) => patch({ phone })}
          />
        </div>
      </section>
    </>
  );
}
export function Branches({ a, patch }: Props) {
  return (
    <>
      {a.branches.map((b, i) => {
        function update(changes: Partial<Branch>) {
          patch({
            branches: a.branches.map((other, j) => (i === j ? { ...b, ...changes } : other)),
          });
        }
        return (
          <section key={i}>
            <div className="flex justify-between gap-2">
              <h2>{i ? "Branch " + (i + 1) : "Main branch"}</h2>
              {!!i && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirm("Remove this branch and its hours?"))
                      patch({ branches: a.branches.filter((_, j) => j !== i) });
                  }}
                >
                  <Trash2 size={16} /> Remove
                </button>
              )}
            </div>
            <div className="reg-grid">
              <Field
                label="Branch name"
                value={b.name}
                required
                change={(name) => update({ name })}
              />
              <Field
                label="Branch phone number"
                type="tel"
                required
                value={b.phone}
                change={(phone) => update({ phone })}
              />
              <Field
                label="Branch email"
                type="email"
                value={b.email}
                change={(email) => update({ email })}
              />
              <Field
                label="Street address"
                value={b.street}
                required
                change={(street) => update({ street })}
              />
              <Field
                label="State or FCT"
                value={b.state}
                required
                change={(state) => update({ state })}
              />
              <Field
                label="City or district"
                value={b.city}
                required
                change={(city) => update({ city })}
              />
              <Field
                label="Local government area"
                value={b.lga}
                change={(lga) => update({ lga })}
              />
              <Field
                label="Landmark"
                value={b.landmark}
                change={(landmark) => update({ landmark })}
              />
            </div>
            <details className="mt-5">
              <summary>
                <MapPin className="inline" size={18} /> Location on map (optional)
              </summary>
              <div className="reg-grid mt-3">
                <Field
                  label="Latitude"
                  type="number"
                  step="any"
                  min={-90}
                  max={90}
                  value={b.latitude}
                  change={(latitude) => update({ latitude })}
                />
                <Field
                  label="Longitude"
                  type="number"
                  step="any"
                  min={-180}
                  max={180}
                  value={b.longitude}
                  change={(longitude) => update({ longitude })}
                />
              </div>
              <a
                target="_blank"
                rel="noreferrer"
                href={
                  "https://www.google.com/maps/search/?api=1&query=" +
                  encodeURIComponent(
                    b.latitude && b.longitude
                      ? b.latitude + "," + b.longitude
                      : [b.street, b.city, b.state, "Nigeria"].join(", "),
                  )
                }
              >
                Check location on Google Maps
              </a>
            </details>
            <hr className="my-6" />
            <h2>Operating hours</h2>
            <button
              type="button"
              onClick={() =>
                update({
                  hours: b.hours.map((h, j) => (j < 5 ? { ...b.hours[0], day: h.day } : h)),
                })
              }
            >
              Apply Monday hours to weekdays
            </button>
            {b.hours.map((h, j) => {
              const set = (v: Partial<typeof h>) =>
                update({ hours: b.hours.map((item, k) => (k === j ? { ...h, ...v } : item)) });
              return (
                <div key={h.day} className="mt-3 flex flex-wrap items-center gap-2">
                  <label className="mr-auto w-36">
                    <input
                      type="checkbox"
                      checked={h.isOpen}
                      onChange={(e) => set({ isOpen: e.target.checked })}
                    />{" "}
                    {h.day}
                  </label>
                  {h.isOpen ? (
                    <div className="flex items-center gap-2">
                      <input
                        aria-label={h.day + " opens"}
                        type="time"
                        required
                        value={h.openTime}
                        onChange={(e) => set({ openTime: e.target.value })}
                      />{" "}
                      to{" "}
                      <input
                        aria-label={h.day + " closes"}
                        type="time"
                        required
                        value={h.closeTime}
                        onChange={(e) => set({ closeTime: e.target.value })}
                      />
                    </div>
                  ) : (
                    <span>Closed all day</span>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
      <button
        type="button"
        disabled={a.branches.length >= 20}
        onClick={() => patch({ branches: [...a.branches, branch()] })}
      >
        <Plus size={18} /> Add another branch
      </button>
    </>
  );
}
export function Services({ a, patch }: Props) {
  const [custom, setCustom] = useState("");
  function add(category: string, name: string) {
    patch({ services: [...a.services, { category, name, price: "", duration: "30" }] });
  }
  return (
    <>
      <section>
        <h2>Imaging modalities offered</h2>
        <div className="reg-grid">
          {Object.keys(catalog).map((m) => (
            <label key={m} className="rounded-lg border p-3 has-checked:bg-emerald-50">
              <input
                type="checkbox"
                checked={a.modalities.includes(m)}
                onChange={(e) => {
                  if (e.target.checked) patch({ modalities: [...a.modalities, m] });
                  else if (
                    !a.services.some((s) => s.category === m) ||
                    confirm("Remove this modality and its services?")
                  )
                    patch({
                      modalities: a.modalities.filter((v) => v !== m),
                      services: a.services.filter((s) => s.category !== m),
                    });
                }}
              />{" "}
              {m}
            </label>
          ))}
        </div>
      </section>
      <section>
        <h2>Common imaging services & pricing</h2>
        <p>Prices apply to all listed branches. Adjust each branch’s catalog after approval.</p>
        {a.modalities.map((m) => (
          <div key={m} className="mt-5 border-t pt-4">
            <h3 className="font-bold">{m}</h3>
            <div className="flex flex-wrap gap-2 my-3">
              {catalog[m]
                .filter((n) => !a.services.some((s) => s.name === n))
                .map((n) => (
                  <button
                    className="border rounded-lg px-3 py-2"
                    type="button"
                    key={n}
                    onClick={() => add(m, n)}
                  >
                    + {n}
                  </button>
                ))}
            </div>
            {a.services.map((s, i) => {
              if (s.category !== m) return null;
              const set = (v: Partial<Service>) =>
                patch({ services: a.services.map((item, j) => (i === j ? { ...s, ...v } : item)) });
              return (
                <div key={i} className="grid gap-3 my-4 sm:grid-cols-[2fr_1fr_1fr_auto] items-end">
                  <Field
                    label="Service name"
                    value={s.name}
                    required
                    change={(name) => set({ name })}
                  />
                  <Field
                    label="Price (₦)"
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={s.price}
                    change={(price) => set({ price })}
                  />
                  <Field
                    label="Minutes"
                    type="number"
                    min={1}
                    max={720}
                    required
                    value={s.duration}
                    change={(duration) => set({ duration })}
                  />
                  <button
                    type="button"
                    aria-label={"Remove " + s.name}
                    onClick={() => patch({ services: a.services.filter((_, j) => j !== i) })}
                  >
                    <Trash2 size={18} />
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        ))}
        {!!a.modalities.length && (
          <div className="reg-grid items-end mt-5">
            <Field
              label="Custom service modality"
              value={a.modalities.includes(custom) ? custom : a.modalities[0]}
              options={a.modalities}
              change={setCustom}
            />
            <button
              type="button"
              onClick={() => add(a.modalities.includes(custom) ? custom : a.modalities[0], "")}
            >
              <Plus size={18} /> Add custom service
            </button>
          </div>
        )}
      </section>
      <section className="space-y-4">
        <h2>Scan appointment availability</h2>
        <label>
          <input
            type="checkbox"
            checked={a.scheduled}
            onChange={(e) => patch({ scheduled: e.target.checked })}
          />{" "}
          Scheduled scan appointments
        </label>
        <label>
          <input
            type="checkbox"
            checked={a.walkIn}
            onChange={(e) => patch({ walkIn: e.target.checked })}
          />{" "}
          Walk-in patients accepted
        </label>
        <p>
          Confirm service availability in the dashboard after approval to enable online bookings.
        </p>
        <Field
          label="Average imaging report turnaround time"
          required
          options={[
            "Same day",
            "Within 24 hours",
            "24–48 hours",
            "48–72 hours",
            "Varies by imaging service",
          ]}
          value={a.turnaround}
          change={(turnaround) => patch({ turnaround })}
        />
        <Field
          label="Contrast availability"
          options={["Available for MRI and CT", "Non-contrast scans only", "Varies by service"]}
          value={a.contrast}
          change={(contrast) => patch({ contrast })}
        />
        <label>
          Scan preparation instructions
          <textarea
            rows={3}
            value={a.preparation}
            maxLength={2000}
            onChange={(e) => patch({ preparation: e.target.value })}
          />
        </label>
      </section>
    </>
  );
}
