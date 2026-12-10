import { supabase } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

// GET /rest/v1/notifications (RLS : uniquement les miennes)
export function getNotifications(limit = 20) {
  return unwrap(
    supabase.from('notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit)
  );
}

export async function getUnreadCount() {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error) return 0;
  return count || 0;
}

export function markRead(notificationId) {
  return unwrap(supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', notificationId));
}

export function markAllRead(userId) {
  return unwrap(
    supabase.from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', userId)
      .is('read_at', null)
  );
}
