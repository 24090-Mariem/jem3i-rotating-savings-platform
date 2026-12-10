import { escapeHtml } from '../utils/helpers.js';
import { initials, formatDate } from '../utils/formatters.js';
import { roleBadge, statusBadge } from './status-badge.js';

// m = ligne group_members avec profile ; actions = HTML des boutons
export function memberRow(m, actions = '') {
  const name = m.profile?.full_name || 'Membre';
  const sub = [m.profile?.email, m.profile?.phone].filter(Boolean).map(escapeHtml).join(' · ');
  return `
    <div class="member-row">
      <span class="avatar">${initials(name)}</span>
      <div class="member-info">
        <div class="member-name">${escapeHtml(name)}</div>
        <div class="member-sub">${sub || '—'} · depuis le ${formatDate(m.joined_at)}</div>
      </div>
      ${roleBadge(m.role)}
      ${m.status !== 'active' ? statusBadge(m.status) : ''}
      ${actions}
    </div>`;
}
