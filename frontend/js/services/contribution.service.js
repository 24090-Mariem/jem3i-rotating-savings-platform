import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

// v_contributions = contributions + cycle + membre + groupe (RLS appliquée)
export function getGroupContributions(groupId) {
  return unwrap(
    supabase.from('v_contributions')
      .select('*')
      .eq('group_id', groupId)
      .order('cycle_number', { ascending: true })
      .order('member_name', { ascending: true })
  );
}

export function getMyContributions(userId) {
  return unwrap(
    supabase.from('v_contributions')
      .select('*')
      .eq('user_id', userId)
      .order('due_date', { ascending: true })
  );
}

export function getContribution(contributionId) {
  return unwrap(supabase.from('v_contributions').select('*').eq('id', contributionId).maybeSingle());
}

export function getCycles(groupId) {
  return unwrap(
    supabase.from('contribution_cycles')
      .select('*')
      .eq('group_id', groupId)
      .order('cycle_number', { ascending: true })
  );
}

// Automatisations "à la demande" (en production : pg_cron)
export async function runAutomations() {
  try {
    await supabase.rpc('detect_late_payments');
    await supabase.rpc('generate_payment_reminders');
  } catch { /* non bloquant */ }
}
