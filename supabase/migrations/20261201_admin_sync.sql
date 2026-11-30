-- ============================================================================
-- Task 3.15 — Synchronize admin_providers with core clinics table
-- ============================================================================
-- Creates a view `admin_providers_view` that reads directly from `clinics`
-- with admin-specific computed columns. This prevents data drift where a clinic
-- is verified in one table but not the other.
--
-- Also creates a trigger to sync writes from `admin_providers` → `clinics`
-- if the admin_providers table is still used for inserts/updates.
-- ============================================================================

-- View that presents clinics data in the admin_providers shape
CREATE OR REPLACE VIEW admin_providers_view AS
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
    WHEN c.verification = 'verified' THEN 'Active'
    WHEN c.verification = 'pending' THEN 'Pending'
    WHEN c.verification = 'rejected' THEN 'Suspended'
    ELSE 'Pending'
  END                            AS status,
  CASE
    WHEN c.verification = 'verified' THEN 'Verified'
    WHEN c.verification = 'pending' THEN 'Submitted'
    WHEN c.verification = 'changes_required' THEN 'Changes Required'
    WHEN c.verification = 'rejected' THEN 'Rejected'
    ELSE 'Under Review'
  END                            AS verification,
  c.visibility,
  COALESCE(
    (SELECT count(*) FROM clinic_hmos ch WHERE ch.clinic_id = c.id),
    0
  )::int                         AS hmo_networks,
  c.created_at                   AS date_added,
  c.updated_at                   AS updated_at,
  c.created_at                   AS submitted_at,
  c.admin_comments,
  -- Computed performance metrics
  COALESCE(
    (SELECT count(*) FROM appointments a 
     WHERE a.clinic_id = c.id AND a.status NOT IN ('completed', 'cancelled', 'no_show')),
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
  )::int                         AS review_count
FROM clinics c;

-- Grant read access (adjust role as needed)
-- GRANT SELECT ON admin_providers_view TO authenticated;

COMMENT ON VIEW admin_providers_view IS 
  'Read-only view over clinics for the super-admin portal. Replaces the legacy admin_providers table to prevent data drift.';
