-- Migration: Add PDF storage to sitrep_versions for version history
-- Stores generated PDF as base64-encoded data for each version

BEGIN;

-- Add column to store PDF data (base64 encoded)
ALTER TABLE public.sitrep_versions
  ADD COLUMN IF NOT EXISTS pdf_data TEXT;

COMMENT ON COLUMN public.sitrep_versions.pdf_data IS
  'Base64-encoded PDF document for this version. Null if not yet generated.';

-- Optional: Add index for faster lookups
-- CREATE INDEX IF NOT EXISTS idx_sitrep_versions_pdf_exists 
--   ON public.sitrep_versions (sitrep_id) 
--   WHERE pdf_data IS NOT NULL;

COMMIT;