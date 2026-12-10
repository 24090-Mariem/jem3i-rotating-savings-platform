import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

// GET /rest/v1/v_payout_schedule?group_id=eq.UUID (tous les cycles + bénéficiaires)
export function getSchedule(groupId) {
  return unwrap(
    supabase.from('v_payout_schedule')
      .select('*')
      .eq('group_id', groupId)
      .order('cycle_number', { ascending: true })
  );
}

export function setRotationOrder(groupId, memberIds) {
  return unwrap(supabase.rpc('set_rotation_order', { p_group_id: groupId, p_member_ids: memberIds, p_method: 'manual' }));
}

export function generateRandomRotation(groupId) {
  return unwrap(supabase.rpc('generate_random_rotation', { p_group_id: groupId }));
}

export function confirmRotation(groupId) {
  return unwrap(supabase.rpc('confirm_rotation', { p_group_id: groupId }));
}

export function markPayoutPaid(cycleId) {
  return unwrap(supabase.rpc('mark_payout_paid', { p_cycle_id: cycleId }));
}

export function castVote(cycleId, candidateMemberId) {
  return unwrap(supabase.rpc('cast_payout_vote', { p_cycle_id: cycleId, p_candidate_member_id: candidateMemberId }));
}

export function applyVoteResult(cycleId) {
  return unwrap(supabase.rpc('apply_vote_result', { p_cycle_id: cycleId }));
}

export function getVotes(cycleId) {
  return unwrap(supabase.from('payout_votes').select('*').eq('cycle_id', cycleId));
}
