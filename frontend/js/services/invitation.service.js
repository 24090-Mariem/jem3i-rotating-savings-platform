import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

export function getInvites(groupId) {
  return unwrap(
    supabase.from('group_invites')
      .select('*')
      .eq('group_id', groupId)
      .order('created_at', { ascending: false })
  );
}

export function createInvite(groupId, { maxUses = null, expiresInDays = 30 } = {}) {
  return unwrap(supabase.rpc('create_invite', {
    p_group_id: groupId, p_max_uses: maxUses, p_expires_in_days: expiresInDays,
  }));
}

export function inviteByEmail(groupId, email) {
  return unwrap(supabase.rpc('invite_member_by_email', { p_group_id: groupId, p_email: email.trim() }));
}

export function joinByCode(code) {
  return unwrap(supabase.rpc('join_group_by_code', { p_code: code.trim() }));
}
