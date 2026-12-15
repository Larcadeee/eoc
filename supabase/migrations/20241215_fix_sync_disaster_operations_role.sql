-- Migration: Fix sync_disaster_operations to handle missing/empty user roles
-- Addresses: "invalid input value for enum user_role: """ error

BEGIN;

-- Update the sync function to properly handle missing roles and avoid enum errors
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
    SELECT upper(coalesce(nullif(p.role, ''), 'ENCODER')) INTO v_role
    FROM public.profiles AS p
    WHERE p.auth_user_id = auth.uid() AND p.status = 'ACTIVE';

    -- If no active profile found, default to ENCODER
    IF v_role IS NULL THEN
      v_role := 'ENCODER';
    END IF;

    IF v_role NOT IN ('ADMIN', 'SUPERVISOR', 'ENCODER') THEN
      RAISE EXCEPTION 'Not authorised to synchronise Disaster Operations: invalid role %', v_role;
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

COMMIT;