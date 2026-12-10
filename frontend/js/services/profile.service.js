import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

// GET /rest/v1/profiles?id=eq.UUID
export function getMyProfile(userId) {
  return unwrap(supabase.from('profiles').select('*').eq('id', userId).maybeSingle());
}

export function updateMyProfile(userId, { full_name, phone }) {
  return unwrap(
    supabase.from('profiles')
      .update({ full_name: full_name.trim(), phone: phone?.trim() || null })
      .eq('id', userId)
      .select()
      .single()
  );
}
