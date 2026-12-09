-- ============================================================================
-- Task 3.16 — Create Supabase Storage Buckets & Policies
-- ============================================================================
-- Ensures the required storage buckets exist with correct RLS policies.
-- Run this migration against your Supabase project.
-- ============================================================================

-- 1. Provider uploads (facility documents, licences, etc.)
INSERT INTO storage.buckets (id, name, public)
VALUES ('provider-uploads', 'provider-uploads', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- 2. Clinic images (facility photographs)
INSERT INTO storage.buckets (id, name, public)
VALUES ('clinic-images', 'clinic-images', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- 3. Lab results (PDF reports — private to patient + lab staff)
INSERT INTO storage.buckets (id, name, public)
VALUES ('lab-results', 'lab-results', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- 4. User avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

-- ═══════════════════════════════════════════════════════════════════════════
-- Storage policies
-- ═══════════════════════════════════════════════════════════════════════════

-- provider-uploads: authenticated users can upload, public can read
DROP POLICY IF EXISTS "Provider uploads: public read" ON storage.objects;
CREATE POLICY "Provider uploads: public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'provider-uploads');

DROP POLICY IF EXISTS "Provider uploads: authenticated write" ON storage.objects;
CREATE POLICY "Provider uploads: authenticated write"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'provider-uploads'
    AND auth.role() = 'authenticated'
  );

DROP POLICY IF EXISTS "Provider uploads: owner update" ON storage.objects;
CREATE POLICY "Provider uploads: owner update"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'provider-uploads'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- clinic-images: providers can upload for their clinic, public read
DROP POLICY IF EXISTS "Clinic images: public read" ON storage.objects;
CREATE POLICY "Clinic images: public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'clinic-images');

DROP POLICY IF EXISTS "Clinic images: authenticated write" ON storage.objects;
CREATE POLICY "Clinic images: authenticated write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'clinic-images' AND EXISTS (
    SELECT 1 FROM public.clinics c WHERE c.owner_id = auth.uid()
    AND c.id::text = (storage.foldername(name))[1]
  ));

ALTER TABLE public.lab_results ADD COLUMN IF NOT EXISTS report_url text;

DROP POLICY IF EXISTS "Lab results: lab staff write" ON storage.objects;
CREATE POLICY "Lab results: lab staff write"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'lab-results' AND EXISTS (
    SELECT 1 FROM public.lab_results r
    WHERE r.id::text = (storage.foldername(name))[2]
      AND r.lab_id::text = (storage.foldername(name))[1]
      AND public.can_publish_results(r.lab_id) AND r.status <> 'published'
  ));

-- Keep a narrow mapping for reports published by the older flat-path uploader.
CREATE TABLE IF NOT EXISTS public.legacy_report_objects (
  result_id bigint PRIMARY KEY REFERENCES public.lab_results(id) ON DELETE CASCADE,
  object_path text UNIQUE NOT NULL
);
ALTER TABLE public.legacy_report_objects ENABLE ROW LEVEL SECURITY;
INSERT INTO public.legacy_report_objects(result_id,object_path)
SELECT min(id),split_part(report_url,'/object/public/lab-results/',2)
FROM public.lab_results
WHERE status='published' AND report_url LIKE '%/object/public/lab-results/%'
GROUP BY split_part(report_url,'/object/public/lab-results/',2)
HAVING count(*)=1 AND split_part(report_url,'/object/public/lab-results/',2) ~ '^[^/]+[.]pdf$'
ON CONFLICT DO NOTHING;
DROP POLICY IF EXISTS legacy_report_access ON public.legacy_report_objects;
CREATE POLICY legacy_report_access ON public.legacy_report_objects FOR SELECT TO authenticated
 USING (EXISTS (SELECT FROM public.lab_results r WHERE r.id=result_id AND r.status='published'
   AND (r.patient_id=auth.uid() OR public.is_staff_of_lab(r.lab_id))));

DROP POLICY IF EXISTS "Lab results: patient read own" ON storage.objects;
CREATE POLICY "Lab results: patient read own" ON storage.objects FOR SELECT TO authenticated
 USING (bucket_id='lab-results' AND (EXISTS (
   SELECT FROM public.lab_results r WHERE r.id::text=(storage.foldername(name))[2]
   AND r.lab_id::text=(storage.foldername(name))[1] AND (public.is_staff_of_lab(r.lab_id)
     OR (r.patient_id=auth.uid() AND r.status='published' AND r.report_url=name)))
   OR EXISTS (SELECT FROM public.legacy_report_objects l WHERE l.object_path=name)));

DROP POLICY IF EXISTS discard_unpublished_pdf ON storage.objects;
CREATE POLICY discard_unpublished_pdf ON storage.objects FOR DELETE TO authenticated
 USING (bucket_id='lab-results' AND EXISTS (SELECT FROM public.lab_results r
 WHERE r.id::text=(storage.foldername(name))[2] AND r.lab_id::text=(storage.foldername(name))[1]
 AND public.can_publish_results(r.lab_id) AND r.report_url IS DISTINCT FROM name));

-- avatars: users can upload their own, public read
DROP POLICY IF EXISTS "Avatars: public read" ON storage.objects;
CREATE POLICY "Avatars: public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "Avatars: owner write" ON storage.objects;
CREATE POLICY "Avatars: owner write"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars'
    AND auth.role() = 'authenticated'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Avatars: owner update" ON storage.objects;
CREATE POLICY "Avatars: owner update"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Avatars: owner delete" ON storage.objects;
CREATE POLICY "Avatars: owner delete"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'avatars'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
