ALTER TABLE clinics ADD COLUMN IF NOT EXISTS governance_status text,
  ADD COLUMN IF NOT EXISTS listing_hidden boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS under_review boolean DEFAULT false;

CREATE OR REPLACE FUNCTION apply_clinic_listing_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.governance_status IS DISTINCT FROM OLD.governance_status OR NEW.listing_hidden IS DISTINCT FROM OLD.listing_hidden THEN
   NEW.is_active := NOT NEW.listing_hidden AND coalesce(NEW.governance_status,'Active') NOT IN ('Suspended','Inactive');
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS clinic_listing_state ON clinics;
CREATE TRIGGER clinic_listing_state BEFORE UPDATE OF governance_status,listing_hidden ON clinics
 FOR EACH ROW EXECUTE FUNCTION apply_clinic_listing_state();

-- View that presents clinics data in the admin_providers shape
CREATE OR REPLACE VIEW admin_providers_view WITH (security_invoker = true) AS
SELECT
  c.id::text                     AS id,
  c.practitioner_name            AS name,
  c.practice_type                AS type,
  c.city,
  c.state,
  CASE
    WHEN c.state IN ('Lagos', 'Ogun', 'Oyo', 'Osun', 'Ondo', 'Ekiti') THEN 'South-West'
    WHEN c.state IN ('Rivers', 'Bayelsa', 'Cross River', 'Akwa Ibom', 'Delta', 'Edo') THEN 'South-South'
    WHEN c.state IN ('Anambra', 'Enugu', 'Imo', 'Abia', 'Ebonyi') THEN 'South-East'
    WHEN c.state IN ('FCT Abuja', 'Plateau', 'Nassarawa', 'Kogi', 'Kwara', 'Benue', 'Niger') THEN 'North-Central'
    WHEN c.state IN ('Kano', 'Kaduna', 'Katsina', 'Sokoto', 'Kebbi', 'Jigawa', 'Zamfara') THEN 'North-West'
    WHEN c.state IN ('Borno', 'Adamawa', 'Yobe', 'Bauchi', 'Gombe', 'Taraba') THEN 'North-East'
    ELSE 'South-West'
  END                            AS region,
  c.address,
  c.phone,
  c.email,
  COALESCE(
    (SELECT array_agg(cs.specialty) FROM clinic_specialties cs WHERE cs.clinic_id = c.id),
    ARRAY[]::text[]
  )                              AS specialties,
  CASE
    WHEN c.governance_status IS NOT NULL THEN c.governance_status
    WHEN NOT c.is_active THEN coalesce(c.governance_status, 'Inactive')
    WHEN c.is_verified OR c.verification = 'verified' THEN 'Active'
    WHEN c.verification = 'pending' THEN 'Pending'
    WHEN c.verification = 'rejected' THEN 'Suspended'
    ELSE 'Pending'
  END                            AS status,
  CASE
    WHEN c.is_verified OR c.verification = 'verified' THEN 'Verified'
    WHEN c.verification = 'pending' AND c.under_review THEN 'Under Review'
    WHEN c.verification = 'pending' THEN 'Submitted'
    WHEN c.verification = 'changes_required' THEN 'Changes Required'
    WHEN c.verification = 'rejected' THEN 'Rejected'
    ELSE 'Under Review'
  END                            AS verification,
  CASE WHEN NOT c.is_active THEN 'Hidden' WHEN c.visibility = 'promoted' THEN 'Promoted' ELSE 'Public' END AS visibility,
  COALESCE(
    (SELECT count(*) FROM clinic_hmos ch WHERE ch.clinic_id = c.id),
    0
  )::int                         AS hmo_networks,
  c.created_at                   AS date_added,
  c.updated_at                   AS updated_at,
  c.created_at                   AS submitted_at,
  c.verification_note AS admin_comments,
  -- Computed performance metrics
  COALESCE(
    (SELECT count(*) FROM appointments a 
     WHERE a.clinic_id = c.id AND a.status::text NOT IN ('completed', 'cancelled', 'no_show')),
    0
  )::int                         AS active_bookings,
  COALESCE(
    (SELECT count(*) FROM appointments a 
     WHERE a.clinic_id = c.id AND a.status = 'completed'),
    0
  )::int                         AS completed_encounters,
  COALESCE(
    (SELECT avg(r.rating) FROM reviews r WHERE r.clinic_id = c.id),
    0
  )::numeric(3,1)                AS average_rating,
  COALESCE(
    (SELECT count(*) FROM reviews r WHERE r.clinic_id = c.id),
    0
  )::int                         AS review_count,
  a.audit_score, a.last_audited_at, a.popularity_score,
  (SELECT jsonb_agg(jsonb_build_object('id',i.id::text,'label',w.title,'category',w.title,
    'status',coalesce(initcap(to_jsonb(i)->>'image_review_status'),'Pending'),'uploadedAt',i.created_at))
    FROM clinic_images i JOIN gallery_wards w ON w.id=i.ward_id WHERE i.clinic_id=c.id) AS photos,
  (SELECT jsonb_agg(jsonb_build_object('hmoId',h.id::text,'hmoName',h.name,'status','Matched','plans','[]'::jsonb))
    FROM clinic_hmos ch JOIN hmos h ON ch.hmo_id=h.id WHERE ch.clinic_id=c.id) AS hmo_matches,
  (SELECT jsonb_agg(jsonb_build_object('id',r.id::text,'rating',r.rating,'comment',r.review_text,
    'patientRef',r.author_name,'date',r.created_at)) FROM reviews r WHERE r.clinic_id=c.id) AS reviews
FROM clinics c LEFT JOIN admin_providers a ON a.id=c.id::text WHERE public.has_admin_write();

GRANT SELECT ON admin_providers_view TO authenticated;

COMMENT ON VIEW admin_providers_view IS 
  'Read-only view over clinics for the super-admin portal. Replaces the legacy admin_providers table to prevent data drift.';
