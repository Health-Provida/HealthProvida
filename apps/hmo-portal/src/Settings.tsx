import { rpc } from "./data";
import { useWorkspace } from "./data";
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { client, initials } from "./data";
import { Card, Fields, Heading, Notice } from "./ui";
import { Password, SignOut } from "./Auth";

function useSubmit() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const feedback = (
    <>
      {error && <p role="alert">{error}</p>}
      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
    </>
  );
  const handle =
    (
      action: (form: FormData) => Promise<void>,
      message: string,
      fail: string,
      reset = true,
    ) =>
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      setBusy(true);
      setError("");
      setNotice("");
      try {
        await action(new FormData(form));
        setNotice(message);
        if (reset) form.reset();
      } catch {
        setError(fail);
      } finally {
        setBusy(false);
      }
    };
  return { busy, feedback, handle };
}

function Profile() {
  const {
    data: { account },
  } = useWorkspace();
  const cache = useQueryClient();
  const { busy, handle, feedback } = useSubmit();
  const save = handle(
    async (form) => {
      const { error } = await rpc("hmo_update_profile", {
        p_name: form.get("name"),
        p_title: form.get("title"),
      });
      if (error) throw error;
      await cache.invalidateQueries({ queryKey: ["workspace"] });
    },
    "Profile saved.",
    "Check your name and job title, then retry.",
    false,
  );
  return (
    <Card title="My profile">
      <div className="row">
        <b className="avatar">{initials(account.name)}</b>
        <div>
          <h3>{account.name}</h3>
          <p>
            {account.title} · {account.organisation}
          </p>
        </div>
      </div>
      <form className="stack" onSubmit={save}>
        <label>
          Full name
          <input
            required
            name="name"
            maxLength={100}
            defaultValue={account.name}
          />
        </label>
        <label>
          Work email
          <input type="email" readOnly value={account.email} />
        </label>
        <label>
          Job title
          <input
            required
            name="title"
            maxLength={100}
            defaultValue={account.title}
          />
        </label>
        {feedback}
        <button disabled={busy} className="primary self-start">
          Save changes
        </button>
      </form>
    </Card>
  );
}

function Security() {
  const { busy, feedback, handle } = useSubmit();
  const save = handle(
    async (form) => {
      const { error } = await client.auth.updateUser({
        current_password: String(form.get("current")),
        password: String(form.get("password")),
      });
      if (error) throw error;
    },
    "Password updated.",
    "Unable to change your password. Check your current password and the new password requirements.",
  );
  return (
    <>
      <Notice>
        <div className="row">
          <ShieldCheck />
          Two-factor authentication is required and enabled.
        </div>
      </Notice>
      <Card title="Change password">
        <form className="stack" onSubmit={save}>
          <Password name="current" label="Current password" existing />
          <Password name="password" label="New password" />
          {feedback}
          <button className="primary self-start" disabled={busy}>
            Update password
          </button>
        </form>
      </Card>
      <Card title="Current session">
        <SignOut />
      </Card>
    </>
  );
}

export function Preferences() {
  const [tab, set] = useState("My profile");
  const {
    data: { account },
  } = useWorkspace();
  return (
    <>
      <Heading
        title="Settings"
        description="Manage your HMO profile and account security."
      />
      <div className="tabs">
        {["My profile", "Organisation", "Security"].map((t) => (
          <button key={t} aria-pressed={t === tab} onClick={() => set(t)}>
            {t}
          </button>
        ))}
      </div>
      <div className="stack max-w-3xl">
        {tab === "My profile" ? (
          <Profile />
        ) : tab === "Security" ? (
          <Security />
        ) : (
          <Card title="Organisation details">
            <Fields
              items={[
                ["HMO organisation", account.organisation],
                ["Organisation reference", "ORG-" + account.orgId],
                [
                  "Workspace scope",
                  "Read-only network, member activity and reporting",
                ],
              ]}
            />
          </Card>
        )}
      </div>
    </>
  );
}
const faq = [
  [
    "How does concierge-led eligibility verification work?",
    "HealthProvida Concierge records each outcome as verified, pending or not verified. Open Eligibility and select a record to review its timeline. Contact support to flag a discrepancy.",
  ],
  [
    "How is provider network information structured?",
    "The directory shows active facilities linked to your HMO. Open a plan to see which providers have been mapped to it. HealthProvida operations manages those links.",
  ],
  [
    "What is included in weekly utilisation reports?",
    "Each completed Monday-to-Sunday week with shared bookings has a summary of attendance, eligibility, waiting times and ratings. Open Reports to download it as CSV or PDF.",
  ],
  [
    "Why are member identifiers masked?",
    "Only the last four characters are shared. Use the booking reference to identify a record without sharing the full member number.",
  ],
];
export function Support() {
  const { busy, feedback, handle } = useSubmit();
  const send = handle(
    async (form) => {
      const { error } = await rpc("hmo_contact_support", {
        p_subject: form.get("subject"),
        p_message: form.get("message"),
      });
      if (error) throw error;
    },
    "Your enquiry was sent to HealthProvida support.",
    "Could not submit your enquiry. Check the subject, message and connection.",
  );
  return (
    <>
      <Heading
        title="Help & support"
        description="Guidance on eligibility, provider networks and weekly reporting."
      />
      <div className="split">
        <Card title="Frequently asked questions">
          {faq.map(([title, answer]) => (
            <details key={title}>
              <summary>{title}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </Card>
        <Card title="Contact support">
          <form className="stack" onSubmit={send}>
            <label>
              Subject
              <input required name="subject" maxLength={120} />
            </label>
            <label>
              Message
              <textarea name="message" rows={6} maxLength={3000} required />
            </label>
            <small>
              Leave out member numbers, clinical details and passwords.
            </small>
            {feedback}
            <button disabled={busy} className="primary">
              Send message
            </button>
          </form>
        </Card>
      </div>
    </>
  );
}
