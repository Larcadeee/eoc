// src/services/sitrepAuditService.js
import { supabase } from './supabase/client';
import { generateSitRepPdf } from './sitrepPdfService';
import { bytesToBase64 } from '../utils/pdfUtils';

const MAX_VERSION_ATTEMPTS = 5;

async function getLatestVersionNumber(sitrepId) {
  const { data, error } = await supabase
    .from('sitrep_versions')
    .select('version_number')
    .eq('sitrep_id', sitrepId)
    .order('version_number', { ascending: false })
    .limit(1);

  if (error) throw error;
  return data?.[0]?.version_number || 0;
}

export async function logTransaction({
  sitrepId,
  incidentId,
  versionNumber,
  user,
  profile,
  action,
  fieldChanged = null,
  previousValue = null,
  newValue = null,
  remarks = ''
}) {
  try {
    await supabase.from('sitrep_transaction_history').insert([
      {
        sitrep_id: sitrepId,
        incident_id: incidentId,
        version_number: versionNumber,
        user_id: user?.id,
        user_name: profile?.full_name || profile?.email || 'System User',
        user_role: profile?.role || 'ENCODER',
        department: profile?.department || 'CDRRMD',
        action,
        field_changed: fieldChanged,
        previous_value: previousValue ? String(previousValue) : null,
        new_value: newValue ? String(newValue) : null,
        remarks
      }
    ]);
  } catch (err) {
    console.error('Audit trail logging failed:', err);
  }
}

export async function createVersionSnapshot({
  sitrepId,
  currentVersion,
  label,
  stage,
  snapshotData,
  user,
  profile,
  entries = {},
  sitrep = null
}) {
  try {
    if (!sitrep) {
      throw new Error('A SitRep is required to generate the version PDF.');
    }

    // Generate the PDF first. A version without its PDF would be an invalid
    // record, so generation failure aborts the whole version creation.
    let pdfBase64;
    try {
      const pdfBytes = await generateSitRepPdf(sitrep, entries, profile || user);
      pdfBase64 = bytesToBase64(pdfBytes);
    } catch (pdfErr) {
      console.error('Failed to generate PDF for version snapshot:', pdfErr);
      throw new Error(`Version PDF generation failed: ${pdfErr.message}`, { cause: pdfErr });
    }

    // 1. Create Snapshot Record with a unique, sequential version number.
    //    The (sitrep_id, version_number) unique index makes concurrent updates
    //    collide instead of duplicating; we then retry with a fresh number.
    let nextVersion = 0;
    let insertError = null;

    for (let attempt = 0; attempt < MAX_VERSION_ATTEMPTS; attempt += 1) {
      const latestVersion = await getLatestVersionNumber(sitrepId);
      nextVersion = Math.max(latestVersion, currentVersion || 0) + 1;

      const { error } = await supabase.from('sitrep_versions').insert([
        {
          sitrep_id: sitrepId,
          version_number: nextVersion,
          // Keep the caller's description but make the version number match
          // the authoritative value (callers build it from possibly stale state).
          version_label: label
            ? label.replace(/^Version\s+\d+/i, `Version ${nextVersion}`)
            : `Version ${nextVersion}`,
          stage: stage || 'DRAFT',
          snapshot_data: snapshotData,
          pdf_data: pdfBase64,
          created_by: user?.id,
          created_by_name: profile?.full_name || profile?.email
        }
      ]);

      insertError = error;
      if (!error) break;
      // 23505 = unique_violation: another update claimed this number first.
      if (error.code !== '23505') break;
    }

    if (insertError) throw insertError;

    // 2. Bump Current Version on Situation Report
    const { error: bumpError } = await supabase
      .from('situation_reports')
      .update({
        current_version: nextVersion,
        workflow_stage: stage,
        last_updated_by: user?.id,
        updated_at: new Date().toISOString()
      })
      .eq('id', sitrepId);

    if (bumpError) throw bumpError;

    // 3. Log to audit trail
    await logTransaction({
      sitrepId,
      versionNumber: nextVersion,
      user,
      profile,
      action: 'VERSION_CREATED',
      fieldChanged: 'version_number',
      previousValue: currentVersion,
      newValue: nextVersion,
      remarks: label
    });

    return nextVersion;
  } catch (err) {
    console.error('Failed to create snapshot version:', err);
    throw err;
  }
}