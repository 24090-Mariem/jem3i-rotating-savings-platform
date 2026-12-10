import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

// Liste des groupes de l'utilisateur (rôle, nb de membres, santé, prochaine échéance)
export function getMyGroups() {
  return unwrap(supabase.rpc('get_my_groups'));
}

// POST /rest/v1/rpc/create_group_with_admin (transactionnel : groupe + admin + cycles + code)
export function createGroup(values) {
  return unwrap(supabase.rpc('create_group_with_admin', {
    p_name: values.name,
    p_description: values.description || null,
    p_contribution_amount: Number(values.contributionAmount),
    p_currency: values.currency,
    p_frequency: values.frequency,
    p_start_date: values.startDate,
    p_due_day: Number(values.dueDay),
    p_member_limit: Number(values.maxMembers),
    p_rotation_method: values.rotationMethod,
  }));
}

export function getGroup(groupId) {
  return unwrap(supabase.from('savings_groups').select('*').eq('id', groupId).maybeSingle());
}

// PATCH /rest/v1/savings_groups?id=eq.UUID (paramètres non financiers uniquement)
export function updateGroup(groupId, { name, description, status }) {
  return unwrap(
    supabase.from('savings_groups')
      .update({ name, description, status })
      .eq('id', groupId)
      .select()
      .single()
  );
}

export function getGroupHealth(groupId) {
  return unwrap(supabase.rpc('calculate_group_health', { p_group_id: groupId }));
}

export function getDashboardStats() {
  return unwrap(supabase.rpc('get_dashboard_stats'));
}

// Historique des opérations du groupe
export function getAuditLog(groupId, limit = 50) {
  return unwrap(
    supabase.from('audit_logs')
      .select('*, actor:profiles(full_name)')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
      .limit(limit)
  );
}

export function getEntityHistory(entityId) {
  return unwrap(
    supabase.from('audit_logs')
      .select('*, actor:profiles(full_name)')
      .eq('entity_id', entityId)
      .order('created_at', { ascending: true })
  );
}
