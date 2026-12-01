-- Migration: Create disaster_operations table for historical disaster records management
-- This table stores disaster operation records across 9 categories:
-- A. Evacuation/IDP, B. House Damage, C. Incident Records, D. Casualties,
-- E. Agriculture and Infrastructure Damage, F. Ports and Flight Operations,
-- G. Class Suspension, H. Service/Communication Interruptions, I. Issuances

-- Creates a unified table with JSONB data field to accommodate all categories
-- without duplicate "DISASTER OPERATIONS" columns.

-- ============================================================================
-- 1. Create the disaster_operations table
-- ============================================================================

CREATE TABLE IF NOT EXISTS disaster_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  disaster_operations TEXT NOT NULL,
  date_of_incident DATE NOT NULL,
  category TEXT NOT NULL CHECK (category IN (
    'EVACUATION',       -- A. Evacuation/IDP
    'HOUSE_DAMAGE',     -- B. House Damage
    'INCIDENT',         -- C. Incident Records
    'CASUALTY',         -- D. Casualties
    'AGRICULTURE',      -- E. Agriculture and Infrastructure Damage
    'PORT_FLIGHT',      -- F. Ports and Flight Operations
    'SUSPENSION',       -- G. Class Suspension
    'INTERRUPTION',     -- H. Service/Communication Interruptions
    'ISSUANCE'          -- I. Issuances
  )),
  data JSONB NOT NULL DEFAULT '{}',
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

COMMENT ON COLUMN disaster_operations.disaster_operations IS
  'Main categorization field identifying the disaster operation type';
COMMENT ON COLUMN disaster_operations.data IS
  'Category-specific fields for this disaster operation record';

CREATE OR REPLACE FUNCTION set_disaster_operations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS disaster_operations_updated_at ON disaster_operations;
CREATE TRIGGER disaster_operations_updated_at
BEFORE UPDATE ON disaster_operations
FOR EACH ROW EXECUTE FUNCTION set_disaster_operations_updated_at();

-- ============================================================================
-- 2. Create indexes for search and filtering performance
-- ============================================================================

-- Index on disaster_operations field (the main categorization field)
CREATE INDEX IF NOT EXISTS idx_disaster_operations_disaster_ops 
ON disaster_operations(disaster_operations);

-- Index on date_of_incident for date filtering
CREATE INDEX IF NOT EXISTS idx_disaster_operations_date 
ON disaster_operations(date_of_incident);

-- Index on category for category-based filtering
CREATE INDEX IF NOT EXISTS idx_disaster_operations_category 
ON disaster_operations(category);

-- Index on created_by for user-based queries
CREATE INDEX IF NOT EXISTS idx_disaster_operations_created_by 
ON disaster_operations(created_by);

-- Combined index for common query patterns (category + date)
CREATE INDEX IF NOT EXISTS idx_disaster_operations_category_date 
ON disaster_operations(category, date_of_incident);

-- ============================================================================
-- 3. Row Level Security (RLS) Policies
-- ============================================================================

-- Enable RLS
ALTER TABLE disaster_operations ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE disaster_operations TO authenticated;

-- Policy: Allow authenticated users to read records
DROP POLICY IF EXISTS "Allow authenticated read access" ON disaster_operations;
CREATE POLICY "Allow authenticated read access"
ON disaster_operations FOR SELECT 
TO authenticated 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid() AND status = 'ACTIVE'
  )
);

-- Active admins, supervisors, and encoders can create records.
DROP POLICY IF EXISTS "Allow encoders to insert" ON disaster_operations;
CREATE POLICY "Allow encoders to insert"
ON disaster_operations FOR INSERT 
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

-- Policy: Allow supervisors and admins to update records
DROP POLICY IF EXISTS "Allow supervisors/admins to update" ON disaster_operations;
CREATE POLICY "Allow supervisors/admins to update"
ON disaster_operations FOR UPDATE 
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

-- Policy: Allow admins to delete records
DROP POLICY IF EXISTS "Allow admins to delete" ON disaster_operations;
CREATE POLICY "Allow admins to delete"
ON disaster_operations FOR DELETE 
TO authenticated 
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE auth_user_id = auth.uid()
      AND status = 'ACTIVE'
      AND role = 'ADMIN'
  )
);