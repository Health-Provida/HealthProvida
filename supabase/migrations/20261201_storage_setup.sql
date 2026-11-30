-- ============================================================================
-- Task 3.16 — Create Supabase Storage Buckets & Policies
-- ============================================================================
-- Ensures the required storage buckets exist with correct RLS policies.
-- Run this migration against your Supabase project.
-- ============================================================================

-- 1. Provider uploads (facility documents, licences, etc.)
INSERT INTO storage.buckets (id, name, public)
VALUES ('provider-uploads', 'provider-uploads', true)
ON CONFLICT (id) DO NOTHING;

-- 2. Clinic images (facility photographs)
INSERT INTO storage.buckets (id, name, public)
VALUES ('clinic-images', 'clinic-images', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Lab results (PDF reports — private to patient + lab staff)
INSERT INTO storage.buckets (id, name, public)
VALUES ('lab-results', 'lab-results', false)
ON CONFLICT (id) DO NOTHING;

-- 4. User avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════════════════
-- Storage policies
-- ═══════════════════════════════════════════════════════════════════════════

-- provider-uploads: authenticated users can upload, public can read
CREATE POLICY "Provider uploads: public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'provider-uploads');

CREATE POLICY "Provider uploads: authenticated write"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'provider-uploads'
    AND auth.role() = 'authenticated'
  );

CREATE POLICY "Provider uploads: owner update"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'provider-uploads'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- clinic-images: providers can upload for their clinic, public read
CREATE POLICY "Clinic images: public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'clinic-images');

CREATE POLICY "Clinic images: authenticated write"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'clinic-images'
    AND auth.role() = 'authenticated'
  );

-- lab-results: lab staff can write, patients can read their own
CREATE POLICY "Lab results: lab staff write"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'lab-results'
    AND auth.role() = 'authenticated'
    AND EXISTS (
      SELECT 1 FROM lab_staff ls WHERE ls.user_id = auth.uid()
    )
  );

CREATE POLICY "Lab results: patient read own"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'lab-results'
    AND (
      -- Lab staff can read all
      EXISTS (SELECT 1 FROM lab_staff ls WHERE ls.user_id = auth.uid())
      OR
      -- Patients can read files in their own folder
      auth.uid()::text = (storage.foldername(name))[1]
    )
  );

-- avatars: users can upload their own, public read
CREATE POLICY "Avatars: public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

CREATE POLICY "Avatars: owner write"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars'
    AND auth.role() = 'authenticated'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Avatars: owner update"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Avatars: owner delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
