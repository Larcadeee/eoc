-- Migration: Unified SitRep / Terminal Report workspace and Disaster Operations integration
--
-- 1. situation_reports gains report_type (SITREP | TERMINAL), the classification
--    collected by the New Entry form. Existing reports default to SITREP.
-- 2. disaster_operations gains sitrep_id, marking the single record that a report
--    workspace maintains in the Disaster Operations module. Historical and
--    manually entered records keep NULL and are never modified.
-- 3. public.sync_disaster_operations(uuid) creates or refreshes that record from
--    the report and its incident. It runs as SECURITY DEFINER so an authorised
--    user can refresh a record they did not create, and verifies the caller's role
--    itself.
--
-- Run once in the Supabase SQL Editor. Every statement is additive and idempotent.

BEGIN;

-- ============================================================================
-- 1. Report classification
-- ============================================================================

ALTER TABLE public.situation_reports
  ADD COLUMN IF NOT EXISTS report_type text NOT NULL DEFAULT 'SITREP';

ALTER TABLE public.situation_reports
  DROP CONSTRAINT IF EXISTS situation_reports_report_type_check;

ALTER TABLE public.situation_reports
  ADD CONSTRAINT situation_reports_report_type_check
    CHECK (report_type IN ('SITREP', 'TERMINAL'));

COMMENT ON COLUMN public.situation_reports.report_type IS
  'SITREP (situational report) or TERMINAL (terminal report).';

-- ============================================================================
-- 2. Provenance of the record a report owns in Disaster Operations
-- ============================================================================

ALTER TABLE public.disaster_operations
  ADD COLUMN IF NOT EXISTS sitrep_id uuid
    REFERENCES public.situation_reports(id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS disaster_operations_sitrep_unique
  ON public.disaster_operations (sitrep_id)
  WHERE sitrep_id IS NOT NULL;

COMMENT ON COLUMN public.disaster_operations.sitrep_id IS
  'Set on the record maintained by a report workspace; NULL for historical and manually entered records.';

-- ============================================================================
-- 3. Synchronisation function
-- ============================================================================

CREATE OR REPLACE FUNCTION public.sync_disaster_operations(p_sitrep_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_role text;
  v_report record;
  v_case_count integer;
  v_record_id uuid;
BEGIN
  IF p_sitrep_id IS NULL THEN
    RAISE EXCEPTION 'A report id is required to synchronise Disaster Operations';
  END IF;

  -- The function runs with its owner's rights, so it checks the caller itself.
  -- A NULL caller (SQL Editor, service role) is trusted.
  IF auth.uid() IS NOT NULL THEN
    SELECT upper(coalesce(p.role, '')) INTO v_role
    FROM public.profiles AS p
    WHERE p.auth_user_id = auth.uid() AND p.status = 'ACTIVE';

    IF v_role IS NULL OR v_role NOT IN ('ADMIN', 'SUPERVISOR', 'ENCODER') THEN
      RAISE EXCEPTION 'Not authorised to synchronise Disaster Operations';
    END IF;
  END IF;

  SELECT
    r.id,
    r.report_number,
    r.report_type,
    r.summary,
    r.current_version,
    r.workflow_stage,
    r.affected_families,
    r.affected_individuals,
    r.evacuation_centers_active,
    r.created_at,
    i.title,
    i.incident_type,
    i.severity,
    i.location
  INTO v_report
  FROM public.situation_reports AS r
  LEFT JOIN public.incidents AS i ON i.id = r.incident_id
  WHERE r.id = p_sitrep_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Report % not found', p_sitrep_id;
  END IF;

  SELECT count(*) INTO v_case_count
  FROM public.incident_cases AS c
  WHERE c.sitrep_id = p_sitrep_id;

  INSERT INTO public.disaster_operations (
    sitrep_id,
    disaster_operations,
    date_of_incident,
    category,
    barangay,
    year,
    month,
    hazard_type,
    data,
    created_by,
    updated_by
  )
  VALUES (
    p_sitrep_id,
    coalesce(nullif(btrim(coalesce(v_report.title, '')), ''), 'Untitled incident'),
    coalesce(v_report.created_at::date, current_date),
    'INCIDENT',
    nullif(btrim(coalesce(v_report.location, '')), ''),
    extract(year FROM coalesce(v_report.created_at, now()))::smallint,
    extract(month FROM coalesce(v_report.created_at, now()))::smallint,
    nullif(upper(btrim(coalesce(v_report.incident_type, ''))), ''),
    jsonb_build_object(
      'report_type', v_report.report_type,
      'report_number', v_report.report_number,
      'type_of_incident', CASE WHEN v_report.report_type = 'TERMINAL'
                               THEN 'Terminal Report' ELSE 'Situational Report' END,
      'severity', nullif(upper(btrim(coalesce(v_report.severity, ''))), ''),
      'workflow_stage', v_report.workflow_stage,
      'current_version', v_report.current_version,
      'affected_families', v_report.affected_families,
      'affected_individuals', v_report.affected_individuals,
      'evacuation_centers_active', v_report.evacuation_centers_active,
      'incident_cases', v_case_count,
      'remarks_other_details', nullif(btrim(coalesce(v_report.summary, '')), '')
    ),
    auth.uid(),
    auth.uid()
  )
  ON CONFLICT (sitrep_id) WHERE sitrep_id IS NOT NULL DO UPDATE
  SET disaster_operations = EXCLUDED.disaster_operations,
      date_of_incident = EXCLUDED.date_of_incident,
      barangay = EXCLUDED.barangay,
      year = EXCLUDED.year,
      month = EXCLUDED.month,
      hazard_type = EXCLUDED.hazard_type,
      data = EXCLUDED.data,
      updated_by = EXCLUDED.updated_by,
      updated_at = now()
  RETURNING id INTO v_record_id;

  RETURN v_record_id;
END;
$$;

COMMENT ON FUNCTION public.sync_disaster_operations(uuid) IS
  'Creates or refreshes the Disaster Operations record owned by a report workspace.';

REVOKE ALL ON FUNCTION public.sync_disaster_operations(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_disaster_operations(uuid) TO authenticated;

-- ============================================================================
-- 4. Bring existing reports into the module
--    Adds a record for each existing report; historical records are untouched.
-- ============================================================================

DO $$
DECLARE
  v_id uuid;
BEGIN
  FOR v_id IN SELECT id FROM public.situation_reports LOOP
    BEGIN
      PERFORM public.sync_disaster_operations(v_id);
    EXCEPTION WHEN others THEN
      RAISE WARNING 'Disaster Operations sync skipped for report %: %', v_id, SQLERRM;
    END;
  END LOOP;
END;
$$;

COMMIT;
