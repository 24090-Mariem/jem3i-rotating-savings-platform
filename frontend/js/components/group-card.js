import { escapeHtml } from '../utils/helpers.js';
import { formatMoney, formatDate, FREQUENCY_LABELS, label } from '../utils/formatters.js';
import { statusBadge, roleBadge, healthBadge } from './status-badge.js';
import { icon } from '../utils/icons.js';

// g = ligne renvoyée par rpc get_my_groups
export function groupCard(g) {
  const isWaiting = g.member_status !== 'active';
  const actions = g.member_status === 'invited'
    ? `<div class="row">
         <button class="btn btn-primary btn-sm" data-accept="${g.membership_id}">Accepter</button>
         <button class="btn btn-outline btn-sm" data-decline="${g.membership_id}">Refuser</button>
       </div>`
    : g.member_status === 'pending'
      ? '<span class="muted small">En attente de validation du responsable</span>'
      : `<a class="btn btn-outline btn-sm" href="group-details.html?id=${g.group_id}">Voir les détails ${icon('arrow-right')}</a>`;

  return `
    <article class="card group-card">
      <div class="row-between">
        <h3 class="group-name">${escapeHtml(g.name)}</h3>
        ${roleBadge(g.role)}
      </div>
      <div class="row">
        ${isWaiting ? statusBadge(g.member_status) : statusBadge(g.group_status)}
        ${healthBadge(g.health)}
      </div>
      <div class="group-meta">
        <div><span>Cotisation</span><strong>${formatMoney(g.contribution_amount, g.currency)}</strong></div>
        <div><span>Fréquence</span><strong>${label(FREQUENCY_LABELS, g.frequency)}</strong></div>
        <div><span>Membres</span><strong>${g.members_count} / ${g.max_members}</strong></div>
        <div><span>Prochaine échéance</span><strong>${formatDate(g.next_due_date)}</strong></div>
      </div>
      ${actions}
    </article>`;
}
