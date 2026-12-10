import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

export function getDisputes(groupId) {
  return unwrap(
    supabase.from('disputes')
      .select('*, opener:profiles!disputes_opened_by_fkey(full_name)')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
  );
}

// POST /rest/v1/disputes (la RLS vérifie l'appartenance au groupe)
export function createDispute({ groupId, userId, contributionId, title, description }) {
  return unwrap(
    supabase.from('disputes')
      .insert({
        group_id: groupId,
        opened_by: userId,
        contribution_id: contributionId || null,
        title: title.trim(),
        description: description.trim(),
      })
      .select()
      .single()
  );
}

export function updateDisputeStatus(disputeId, status, resolution = null) {
  return unwrap(supabase.rpc('update_dispute_status', {
    p_dispute_id: disputeId, p_status: status, p_resolution: resolution,
  }));
}
