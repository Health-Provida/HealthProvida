import postgres from "npm:postgres@3.4.7";
import { z } from "npm:zod@3.25.76";
import { cors, db, env, json } from "../_shared/services.ts";
import { applicationRows, validate } from "./model.ts";

const text = z.string().trim().max(250);
const hours = z
  .array(
    z.object({
      day: text,
      isOpen: z.boolean(),
      openTime: text,
      closeTime: text,
    }),
  )
  .length(7);
const application = z.object({
  name: text,
  number: text,
  type: text,
  otherType: text,
  website: text,
  contact: text,
  role: text,
  email: text,
  phone: text,
  modalities: z.array(text).min(1).max(9),
  services: z
    .array(
      z.object({ category: text, name: text, price: text, duration: text }),
    )
    .min(1)
    .max(150),
  scheduled: z.boolean(),
  walkIn: z.boolean(),
  turnaround: text,
  contrast: text,
  preparation: z.string().max(2000),
  identity: text,
  authorized: z.literal(true),
  consent: z.literal(true),
  registration: text,
  branches: z
    .array(
      z.object({
        name: text,
        phone: text,
        email: text,
        street: text,
        city: text,
        state: text,
        lga: text,
        landmark: text,
        latitude: text,
        longitude: text,
        hours,
      }),
    )
    .min(1)
    .max(20),
});
const request = z.discriminatedUnion("action", [
  z.object({ action: z.literal("submit"), id: z.string().uuid(), application }),
  z.object({ action: z.literal("approve"), id: z.string().uuid() }),
]);
const sql = postgres(env("SUPABASE_DB_URL"), {
  prepare: false,
  max: 1,
  idle_timeout: 10,
  connect_timeout: 10,
});
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer /i, "");
    if (!token) return json({ error: "Sign in required" }, 401);
    const {
      data: { user },
      error,
    } = await db().auth.getUser(token);
    if (error || !user?.email_confirmed_at)
      return json({ error: "Verify your email before continuing." }, 401);
    const parsed = request.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Check your application fields." }, 400);
    const body = parsed.data;
    return await sql.begin(async (tx) => {
      // The approval RPC checks auth.uid(). Derive it only from Supabase Auth.
      await tx`select set_config('request.jwt.claim.sub',${user.id},true)`;
      if (body.action === "approve") {
        const [admin] = await tx`select public.has_admin_write() as allowed`;
        if (!admin?.allowed)
          return json({ error: "Reviewer access required" }, 403);
        const [row] =
          await tx`select * from public.provider_applications where id=${body.id} and status='pending' and practitioner_type='Diagnostic Center' and applicant_id is not null for update`;
        const meta = row?.operating_hours?.[7]?.imaging;
        if (meta?.version !== 1)
          return json({ error: "Refresh this application." }, 409);
        const a = application.parse({
          ...meta,
          registration: row.registration_document || "",
          branches: [
            {
              name: meta.branch,
              phone: row.phone,
              email: row.email,
              street: row.address.slice(0, 250),
              state: row.state,
              city: row.city,
              lga: "",
              landmark: "",
              latitude: "",
              longitude: "",
              hours: row.operating_hours.slice(0, 7),
            },
          ],
        });
        if ([0, 1, 2, 3].some((i) => validate(a, i)))
          return json({ error: "Invalid application." }, 400);
        const [approved] =
          await tx`select public.approve_provider_application(${body.id}::uuid) as result`;
        const id = approved.result.clinic_id;
        const schedule = Object.fromEntries(
          a.branches[0].hours.flatMap((h, i) =>
            h.isOpen ? [[i + 1, { open: h.openTime, close: h.closeTime }]] : [],
          ),
        );
        await tx`update public.clinics set city=${row.city},state=${row.state},latitude=${row.latitude},longitude=${row.longitude} where id=${id}`;
        await tx`insert into public.imaging_centers(clinic_id,hours,paused) values(${id},${tx.json(schedule)},${!a.scheduled})`;
        const services = a.services.map((s) => ({
          clinic_id: id,
          name: s.name,
          category: s.category,
          price: +s.price,
          duration: +s.duration,
          location: a.branches[0].name,
          turnaround: a.turnaround,
          confirmed: false,
        }));
        await tx`insert into public.imaging_services ${tx(services)}`;
        return json({ clinic_id: id });
      }
      const a = body.application;
      for (let i = 0; i < 4; i++) {
        const message = validate(a, i);
        if (message) return json({ error: message }, 400);
      }
      const [profile] =
        await tx`select id from public.profiles where id=${user.id} and status='active' for update`;
      if (!profile) return json({ error: "Active profile required." }, 403);
      const [existing] =
        await tx`select id from public.provider_applications where applicant_id=${user.id} and id=${body.id}`;
      if (existing) return json({ id: existing.id });
      for (const path of [a.identity, a.registration].filter(Boolean)) {
        const [file] =
          await tx`select 1 from storage.objects where bucket_id='registration-documents' and name=${path} and owner_id=${user.id}`;
        if (!path.startsWith(user.id + "/") || !file)
          return json({ error: "Upload your documents again." }, 400);
      }
      const [pending] =
        await tx`select id from public.provider_applications where applicant_id=${user.id} and status='pending' and operating_hours->7->'imaging' is not null`;
      if (pending)
        return json(
          {
            error:
              "You already have a pending application. Refresh to see its status.",
          },
          409,
        );
      for (const [i, row] of applicationRows(a, user.id, body.id).entries()) {
        const values = {
          ...row,
          id: i === 0 ? body.id : crypto.randomUUID(),
          operating_hours: tx.json(
            JSON.parse(JSON.stringify(row.operating_hours)),
          ),
        };
        await tx`insert into public.provider_applications ${tx(values)}`;
      }
      return json({ id: body.id });
    });
  } catch (error) {
    console.error(
      "Imaging registration",
      error instanceof Error ? error.name : "failed",
    );
    return json(
      { error: "Unable to process this application. Please retry." },
      500,
    );
  }
});
