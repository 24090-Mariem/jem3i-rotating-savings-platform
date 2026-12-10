import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

// GET /rest/v1/group_members?group_id=eq.UUID
export function getGroupMembers(groupId) {
  return unwrap(
    supabase.from('group_members')
      .select('id, group_id, user_id, role, status, joined_at, profile:profiles(full_name, email, phone)')
      .eq('group_id', groupId)
      .order('role', { ascending: true })
      .order('joined_at', { ascending: true })
  );
}

export function getMyMembership(groupId, userId) {
  return unwrap(
    supabase.from('group_members')
      .select('*')
      .eq('group_id', groupId)
      .eq('user_id', userId)
      .maybeSingle()
  );
}

// Accepter/refuser : invitation (par l'invité) ou demande (par l'admin)
export function respondMembership(memberId, accept) {
  return unwrap(supabase.rpc('respond_membership', { p_member_id: memberId, p_accept: accept }));
}

export function removeMember(memberId) {
  return unwrap(supabase.rpc('remove_member', { p_member_id: memberId }));
}
