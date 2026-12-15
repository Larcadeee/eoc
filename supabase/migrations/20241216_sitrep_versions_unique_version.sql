-- Migration: Enforce unique, sequential version numbers per SitRep.
-- Makes concurrent version creation race-safe: the second writer gets a
-- unique_violation and retries with the next number instead of duplicating.
--
-- Safe to run after 20241215_sitrep_version_pdf_storage.sql.
-- If this fails because duplicates already exist, inspect them with:
--   SELECT sitrep_id, version_number, count(*)
--   FROM public.sitrep_versions
--   GROUP BY sitrep_id, version_number
--   HAVING count(*) > 1;

BEGIN;

DO $$
DECLARE
  duplicate record;
BEGIN
  SELECT sitrep_id, version_number, count(*) AS occurrences
    INTO duplicate
    FROM public.sitrep_versions
   GROUP BY sitrep_id, version_number
  HAVING count(*) > 1
   LIMIT 1;

  IF FOUND THEN
    RAISE EXCEPTION
      'Duplicate sitrep_versions rows found (sitrep_id=%, version_number=%, count=%). Resolve them before adding the unique index.',
      duplicate.sitrep_id, duplicate.version_number, duplicate.occurrences;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS sitrep_versions_sitrep_version_uniq
  ON public.sitrep_versions (sitrep_id, version_number);

COMMENT ON INDEX public.sitrep_versions_sitrep_version_uniq IS
  'One row per version number per SitRep; prevents duplicate versions during concurrent updates.';

-- Speeds up the version-history query (newest first) used by the UI.
CREATE INDEX IF NOT EXISTS sitrep_versions_sitrep_created_idx
  ON public.sitrep_versions (sitrep_id, created_at DESC);

COMMIT;
