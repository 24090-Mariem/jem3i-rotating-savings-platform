import { supabase, PROOF_BUCKET } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

export function validateProofFile(file) {
  if (!file) return 'Sélectionnez un fichier.';
  if (!ALLOWED.includes(file.type)) return 'Format accepté : JPG, PNG, WEBP ou PDF.';
  if (file.size > MAX_SIZE) return 'Le fichier dépasse 5 Mo.';
  return null;
}

// Storage : payment-proofs/<group_id>/<user_id>/<horodatage>-<nom>
export async function uploadProof(file, { groupId, userId }) {
  const safeName = file.name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(-60);
  const path = `${groupId}/${userId}/${Date.now()}-${safeName}`;
  await unwrap(supabase.storage.from(PROOF_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  }));
  return path;
}

// POST /rest/v1/rpc/submit_payment_proof
export function submitProof(contributionId, storagePath, note) {
  return unwrap(supabase.rpc('submit_payment_proof', {
    p_contribution_id: contributionId,
    p_storage_path: storagePath,
    p_note: note || null,
  }));
}

export async function uploadAndSubmitProof(file, { contributionId, groupId, userId, note }) {
  const path = await uploadProof(file, { groupId, userId });
  return submitProof(contributionId, path, note);
}

export function getProofs(contributionId) {
  return unwrap(
    supabase.from('payment_proofs')
      .select('*, uploader:profiles!payment_proofs_uploaded_by_fkey(full_name), reviewer:profiles!payment_proofs_reviewed_by_fkey(full_name)')
      .eq('contribution_id', contributionId)
      .order('created_at', { ascending: false })
  );
}

// URL temporaire (bucket privé)
export async function getProofUrl(storagePath) {
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(storagePath, 3600);
  if (error) return null;
  return data.signedUrl;
}

// POST /rest/v1/rpc/confirm_contribution
export function confirmContribution(contributionId) {
  return unwrap(supabase.rpc('confirm_contribution', { p_contribution_id: contributionId }));
}

export function rejectContribution(contributionId, reason) {
  return unwrap(supabase.rpc('reject_contribution', { p_contribution_id: contributionId, p_reason: reason }));
}
