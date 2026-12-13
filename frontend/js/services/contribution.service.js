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

// ---------- Règle unique « justificatif à vérifier » ----------
// Utilisée partout (tableau de bord, onglets, page du groupe) pour que les
// compteurs donnent toujours le même chiffre :
// - justificatif envoyé (status « submitted »),
// - par un membre toujours actif du groupe,
// - et pas par la personne qui consulte (on ne valide pas son propre paiement).
export function isAwaitingReview(contribution, viewerId) {
  return contribution.status === 'submitted'
    && contribution.member_status === 'active'
    && contribution.user_id !== viewerId;
}

// Droit d'agir (Confirmer / Rejeter) : tout justificatif envoyé, sauf le sien.
// Plus large que le comptage : un paiement envoyé par un membre parti depuis
// reste vérifiable, comme avant.
export function canReviewContribution(contribution, viewerId) {
  return contribution.status === 'submitted' && contribution.user_id !== viewerId;
}

export function countAwaitingReview(contributions, viewerId) {
  return (contributions || []).filter((c) => isAwaitingReview(c, viewerId)).length;
}
