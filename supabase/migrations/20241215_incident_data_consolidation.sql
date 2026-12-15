-- Migration: Consolidated Incident Data Structure for SitRep
-- Creates a unified table for all incident data previously spread across department entries
-- Matches the exact fields used by SitRepDocument for report generation

BEGIN;

-- ============================================================================
-- 1. Unified Incident Data Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.incident_data (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sitrep_id UUID NOT NULL REFERENCES public.situation_reports(id) ON DELETE CASCADE,
  incident_id UUID REFERENCES public.incidents(id) ON DELETE SET NULL,
  
  -- Barangay: Affected Population
  affected_population JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- Barangay: Damaged Houses
  damaged_houses JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- CSWD: Inside Evacuation Centers
  inside_ecs JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- CSWD: Outside Evacuation Centers
  outside_ecs JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- CSWD: Age Distribution
  age_distribution JSONB NOT NULL DEFAULT '{}'::jsonb,
  
  -- CSWD: Sector Breakdown
  sector_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  
  -- CGSD: Roads and Bridges
  roads JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- CGSD: Power Lifelines
  power JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- CAVD: Flooded/Landslide Areas
  flooded_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- BCWD: Water Interruptions
  water_interruptions JSONB NOT NULL DEFAULT '[]'::jsonb,
  
  -- PAGASA: Weather Bulletin
  bulletin_number TEXT,
  signal_level TEXT DEFAULT 'None',
  rainfall_24h TEXT,
  forecast TEXT,
  
  -- Metadata
  status TEXT NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Ensure one record per sitrep
  CONSTRAINT incident_data_sitrep_unique UNIQUE (sitrep_id)
);

COMMENT ON TABLE public.incident_data IS
  'Unified incident data structure matching SitRep form fields. Replaces department-separated entries.';

COMMENT ON COLUMN public.incident_data.affected_population IS
  'Array of {barangay, families, persons} from Barangay section';
COMMENT ON COLUMN public.incident_data.damaged_houses IS
  'Array of {barangay, totally, partially} from Barangay section';
COMMENT ON COLUMN public.incident_data.inside_ecs IS
  'Array of {ec_name, location_barangay, families_cum, families_now, persons_cum, persons_now, origin_barangay, remarks} from CSWD';
COMMENT ON COLUMN public.incident_data.outside_ecs IS
  'Array of {host_residence, families_cum, families_now, persons_cum, persons_now, origin_barangay} from CSWD';
COMMENT ON COLUMN public.incident_data.age_distribution IS
  'Object with {infants_m, infants_f, toddlers_m, toddlers_f, preschoolers_m, preschoolers_f, children_m, children_f, teenagers_m, teenagers_f, adults_m, adults_f, seniors_m, seniors_f} from CSWD';
COMMENT ON COLUMN public.incident_data.sector_breakdown IS
  'Object with {pregnant, unaccompanied_m, unaccompanied_f, pwds_m, pwds_f, solo_m, solo_f, indigenous_m, indigenous_f} from CSWD';
COMMENT ON COLUMN public.incident_data.roads IS
  'Array of {affected_area, description, status, actions_taken, remarks} from CGSD';
COMMENT ON COLUMN public.incident_data.power IS
  'Array of {barangay, time_interrupted, time_restored, status, remarks} from CGSD';
COMMENT ON COLUMN public.incident_data.flooded_areas IS
  'Array of {barangay, sitio, water_level, agri_damage_cost, remarks} from CAVD';
COMMENT ON COLUMN public.incident_data.water_interruptions IS
  'Array of {barangay, time_interrupted, time_restored, status, remarks} from BCWD';
COMMENT ON COLUMN public.incident_data.bulletin_number IS
  'PAGASA bulletin number';
COMMENT ON COLUMN public.incident_data.signal_level IS
  'PAGASA wind signal level (None, Signal No. 1-4)';
COMMENT ON COLUMN public.incident_data.rainfall_24h IS
  'PAGASA 24-hour rainfall observation';
COMMENT ON COLUMN public.incident_data.forecast IS
  'PAGASA synoptic forecast discussion';

-- ============================================================================
-- 2. Updated at trigger
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_incident_data_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS incident_data_updated_at ON public.incident_data;
CREATE TRIGGER incident_data_updated_at
BEFORE UPDATE ON public.incident_data
FOR EACH ROW EXECUTE FUNCTION public.set_incident_data_updated_at();

-- ============================================================================
-- 3. Row Level Security
-- ============================================================================

ALTER TABLE public.incident_data ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.incident_data TO authenticated;

-- Policy: Allow authenticated users with active profiles to read
DROP POLICY IF EXISTS "Allow authenticated read access" ON public.incident_data;
CREATE POLICY "Allow authenticated read access"
ON public.incident_data FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND status = 'ACTIVE'
  )
);

-- Policy: Allow encoders, supervisors, admins to insert
DROP POLICY IF EXISTS "Allow encoders to insert" ON public.incident_data;
CREATE POLICY "Allow encoders to insert"
ON public.incident_data FOR INSERT
TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND status = 'ACTIVE'
      AND role IN ('ADMIN', 'SUPERVISOR', 'ENCODER')
  )
);

-- Policy: Allow supervisors/admins to update, encoders can update their own
DROP POLICY IF EXISTS "Allow supervisors/admins to update" ON public.incident_data;
CREATE POLICY "Allow supervisors/admins to update"
ON public.incident_data FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND status = 'ACTIVE'
      AND (
        role IN ('ADMIN', 'SUPERVISOR')
        OR (role = 'ENCODER' AND created_by = auth.uid())
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND status = 'ACTIVE'
      AND (
        role IN ('ADMIN', 'SUPERVISOR')
        OR (role = 'ENCODER' AND created_by = auth.uid())
      )
  )
);

-- Policy: Allow admins to delete
DROP POLICY IF EXISTS "Allow admins to delete" ON public.incident_data;
CREATE POLICY "Allow admins to delete"
ON public.incident_data FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND status = 'ACTIVE'
      AND role = 'ADMIN'
  )
);

-- ============================================================================
-- 4. Migrate existing data from sitrep_department_entries
-- ============================================================================

DO $$
DECLARE
  v_sitrep RECORD;
  v_barangay JSONB;
  v_cswd JSONB;
  v_cgsd JSONB;
  v_cavd JSONB;
  v_bcwd JSONB;
  v_pagasa JSONB;
  v_incident_id UUID;
  v_created_by UUID;
BEGIN
  FOR v_sitrep IN SELECT id, incident_id, encoded_by FROM public.situation_reports LOOP
    -- Get data from each department entry
    SELECT data INTO v_barangay FROM public.sitrep_department_entries WHERE sitrep_id = v_sitrep.id AND department = 'BARANGAY';
    SELECT data INTO v_cswd FROM public.sitrep_department_entries WHERE sitrep_id = v_sitrep.id AND department = 'CSWD';
    SELECT data INTO v_cgsd FROM public.sitrep_department_entries WHERE sitrep_id = v_sitrep.id AND department = 'CGSD';
    SELECT data INTO v_cavd FROM public.sitrep_department_entries WHERE sitrep_id = v_sitrep.id AND department = 'CAVD';
    SELECT data INTO v_bcwd FROM public.sitrep_department_entries WHERE sitrep_id = v_sitrep.id AND department = 'BCWD';
    SELECT data INTO v_pagasa FROM public.sitrep_department_entries WHERE sitrep_id = v_sitrep.id AND department = 'PAGASA';
    
    -- Get creator
    SELECT encoded_by INTO v_created_by FROM public.situation_reports WHERE id = v_sitrep.id;
    
    -- Insert or update consolidated record
    INSERT INTO public.incident_data (
      sitrep_id,
      incident_id,
      affected_population,
      damaged_houses,
      inside_ecs,
      outside_ecs,
      age_distribution,
      sector_breakdown,
      roads,
      power,
      flooded_areas,
      water_interruptions,
      bulletin_number,
      signal_level,
      rainfall_24h,
      forecast,
      status,
      created_by,
      updated_by
    ) VALUES (
      v_sitrep.id,
      v_sitrep.incident_id,
      COALESCE(v_barangay->'affected_population', '[]'::jsonb),
      COALESCE(v_barangay->'damaged_houses', '[]'::jsonb),
      COALESCE(v_cswd->'inside_ecs', '[]'::jsonb),
      COALESCE(v_cswd->'outside_ecs', '[]'::jsonb),
      COALESCE(v_cswd->'age_distribution', '{}'::jsonb),
      COALESCE(v_cswd->'sector_breakdown', '{}'::jsonb),
      COALESCE(v_cgsd->'roads', '[]'::jsonb),
      COALESCE(v_cgsd->'power', '[]'::jsonb),
      COALESCE(v_cavd->'flooded_areas', '[]'::jsonb),
      COALESCE(v_bcwd->'water_interruptions', '[]'::jsonb),
      v_pagasa->>'bulletin_number',
      v_pagasa->>'signal_level',
      v_pagasa->>'rainfall_24h',
      v_pagasa->>'forecast',
      CASE 
        WHEN (v_barangay IS NOT NULL OR v_cswd IS NOT NULL OR v_cgsd IS NOT NULL OR v_cavd IS NOT NULL OR v_bcwd IS NOT NULL OR v_pagasa IS NOT NULL)
        THEN 'IN_PROGRESS'
        ELSE 'NOT_STARTED'
      END,
      v_created_by,
      v_created_by
    )
    ON CONFLICT (sitrep_id) DO UPDATE SET
      incident_id = EXCLUDED.incident_id,
      affected_population = EXCLUDED.affected_population,
      damaged_houses = EXCLUDED.damaged_houses,
      inside_ecs = EXCLUDED.inside_ecs,
      outside_ecs = EXCLUDED.outside_ecs,
      age_distribution = EXCLUDED.age_distribution,
      sector_breakdown = EXCLUDED.sector_breakdown,
      roads = EXCLUDED.roads,
      power = EXCLUDED.power,
      flooded_areas = EXCLUDED.flooded_areas,
      water_interruptions = EXCLUDED.water_interruptions,
      bulletin_number = EXCLUDED.bulletin_number,
      signal_level = EXCLUDED.signal_level,
      rainfall_24h = EXCLUDED.rainfall_24h,
      forecast = EXCLUDED.forecast,
      status = EXCLUDED.status,
      updated_by = EXCLUDED.updated_by,
      updated_at = NOW();
  END LOOP;
END;
$$;

COMMIT;