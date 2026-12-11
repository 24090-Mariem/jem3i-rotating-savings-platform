import { initAppShell } from '../app.js';
import { $, escapeHtml, toast, errorMessage, emptyBlock } from '../utils/helpers.js';
import { formatMoney, formatDate, relativeTime, daysUntil } from '../utils/formatters.js';
import { getDashboardStats, getMyGroups } from '../services/group.service.js';
import { getMyContributions, runAutomations } from '../services/contribution.service.js';
import { getNotifications } from '../services/notification.service.js';
import { respondMembership } from '../services/member.service.js';
import { groupCard } from '../components/group-card.js';
import { statusBadge } from '../components/status-badge.js';
import { icon } from '../utils/icons.js';

const ctx = await initAppShell({ active: 'dashboard' });
if (ctx) await render();

async function render() {
  const page = $('#page');
  // Détection des retards + rappels (MVP : à chaque visite du Dashboard)
  await runAutomations();

  let stats, groups, contributions, notifications;
  try {
    [stats, groups, contributions, notifications] = await Promise.all([
      getDashboardStats(),
      getMyGroups(),
      getMyContributions(ctx.user.id),
      getNotifications(6),
    ]);
  } catch (err) {
    page.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
    return;
  }

  const activeGroups = groups.filter((g) => g.member_status === 'active');
  const invitations = groups.filter((g) => g.member_status === 'invited');
  const atRisk = activeGroups.filter((g) => g.health === 'AT_RISK');
  const mine = contributions.filter((c) => c.member_status === 'active');

  const upcoming = mine
    .filter((c) => c.status !== 'confirmed')
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 5);

  const recent = mine
    .filter((c) => c.status === 'confirmed' || c.status === 'submitted')
    .sort((a, b) => (b.confirmed_at || b.submitted_at || '').localeCompare(a.confirmed_at || a.submitted_at || ''))
    .slice(0, 5);

  const payout = stats.upcoming_payout;
  const firstGroup = activeGroups[0];

  page.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Tableau de bord</h1>
        <p>Vue d'ensemble de vos tontines</p>
      </div>
      <div class="actions">
        <a class="btn btn-primary" href="create-group.html">＋ Créer un groupe</a>
      </div>
    </div>

    ${invitations.map((g) => `
      <div class="card invitation-card mb-4">
        <div class="row-between">
          <div><strong>Invitation :</strong> rejoindre « ${escapeHtml(g.name)} » —
            ${formatMoney(g.contribution_amount, g.currency)} par cycle</div>
          <div class="row">
            <button class="btn btn-primary btn-sm" data-accept="${g.membership_id}">Accepter</button>
            <button class="btn btn-outline btn-sm" data-decline="${g.membership_id}">Refuser</button>
          </div>
        </div>
      </div>`).join('')}

    ${stats.to_review > 0 ? `
      <div class="alert alert-info mb-4">
        ${icon('file-text')} <strong>${stats.to_review}</strong> justificatif(s) attendent votre vérification.
        <a href="${firstAdminReviewLink(activeGroups)}">Vérifier maintenant ${icon('arrow-right')}</a>
      </div>` : ''}

    <section class="grid grid-4">
      <div class="card stat-card highlight">
        <span class="stat-label">Total épargné</span>
        <span class="stat-value">${formatMoney(stats.total_savings)}</span>
        <span class="stat-sub">Contributions confirmées</span>
      </div>
      <div class="card stat-card">
        <span class="stat-label">Groupes actifs</span>
        <span class="stat-value">${stats.active_groups}</span>
        <span class="stat-sub">${atRisk.length ? `${atRisk.length} à risque` : 'Tous réguliers'}</span>
      </div>
      <div class="card stat-card">
        <span class="stat-label">Cotisations en attente</span>
        <span class="stat-value">${stats.pending_contributions}</span>
        <span class="stat-sub">${stats.late_contributions ? `dont ${stats.late_contributions} en retard` : 'Aucun retard'}</span>
      </div>
      <div class="card stat-card">
        <span class="stat-label">Prochain versement</span>
        <span class="stat-value">${payout ? formatMoney(payout.amount, payout.currency) : '—'}</span>
        <span class="stat-sub">${payout ? `${escapeHtml(payout.group_name)} · ${formatDate(payout.due_date)}` : 'Aucun versement planifié'}</span>
      </div>
    </section>

    <div class="quick-actions mt-4">
      <a class="btn btn-outline btn-sm" href="my-groups.html">Voir tous les groupes</a>
      <a class="btn btn-outline btn-sm" href="contributions.html">Voir mes contributions</a>
      <a class="btn btn-outline btn-sm" href="${firstGroup ? `rotation-schedule.html?id=${firstGroup.group_id}` : 'my-groups.html'}">Voir le calendrier</a>
    </div>

    <div class="dashboard-grid">
      <div class="stack">
        <section class="card">
          <div class="card-header"><h2>Mes groupes actifs</h2><a href="my-groups.html" class="small">Tout voir</a></div>
          ${activeGroups.length
            ? `<div class="grid grid-2">${activeGroups.slice(0, 4).map(groupCard).join('')}</div>`
            : `${emptyBlock('Vous ne participez encore à aucune tontine.', icon('users'))}
               <div class="row" style="justify-content:center">
                 <a class="btn btn-primary" href="create-group.html">Créer un groupe</a>
                 <a class="btn btn-outline" href="my-groups.html">Rejoindre avec un code</a>
               </div>`}
        </section>

        <section class="card">
          <div class="card-header"><h2>Paiements à venir</h2><a href="contributions.html" class="small">Tout voir</a></div>
          ${upcoming.length ? `
            <div class="list">
              ${upcoming.map((c) => {
                const d = daysUntil(c.due_date);
                const when = d < 0 ? `${-d} j de retard` : d === 0 ? 'aujourd\'hui' : `dans ${d} j`;
                return `
                <div class="list-item">
                  <div>
                    <div class="title">${escapeHtml(c.group_name)} · cycle ${c.cycle_number}</div>
                    <div class="meta">${formatMoney(c.expected_amount, c.currency)} · échéance ${formatDate(c.due_date)} (${when})</div>
                  </div>
                  <div class="row">
                    ${statusBadge(c.effective_status)}
                    <a class="btn btn-sm ${c.status === 'submitted' ? 'btn-outline' : 'btn-primary'}" href="contribution-details.html?id=${c.id}">
                      ${c.status === 'submitted' ? 'Voir' : 'Payer'}</a>
                  </div>
                </div>`;
              }).join('')}
            </div>` : emptyBlock('Aucun paiement en attente. Bravo !', icon('circle-check'))}
        </section>
      </div>

      <div class="stack">
        <section class="card">
          <h2>Alertes</h2>
          ${renderAlerts(atRisk, notifications, stats)}
        </section>

        <section class="card">
          <h2>Transactions récentes</h2>
          ${recent.length ? `
            <div class="list">
              ${recent.map((c) => `
                <a class="list-item" href="contribution-details.html?id=${c.id}" style="color:inherit">
                  <div>
                    <div class="title">${formatMoney(c.expected_amount, c.currency)}</div>
                    <div class="meta">${escapeHtml(c.group_name)} · cycle ${c.cycle_number}</div>
                  </div>
                  ${statusBadge(c.status)}
                </a>`).join('')}
            </div>` : emptyBlock('Aucune transaction pour le moment.', icon('receipt'))}
        </section>
      </div>
    </div>`;

  page.querySelectorAll('[data-accept],[data-decline]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const accept = Boolean(btn.dataset.accept);
      try {
        await respondMembership(btn.dataset.accept || btn.dataset.decline, accept);
        toast(accept ? 'Bienvenue dans le groupe !' : 'Invitation refusée', 'success');
        await render();
      } catch (err) {
        toast(errorMessage(err), 'error');
      }
    });
  });
}

function firstAdminReviewLink(groups) {
  const adminGroup = groups.find((g) => g.role === 'admin');
  return adminGroup ? `contributions.html?id=${adminGroup.group_id}&filter=submitted` : 'my-groups.html';
}

function renderAlerts(atRisk, notifications, stats) {
  const items = [];
  atRisk.forEach((g) => items.push({
    icon: icon('shield-alert', 'icon-alert'), text: `« ${escapeHtml(g.name)} » est à risque (cotisation en retard ou litige ouvert).`,
    link: `group-details.html?id=${g.group_id}`,
  }));
  if (stats.late_contributions > 0) {
    items.push({ icon: icon('clock', 'icon-alert'), text: `Vous avez ${stats.late_contributions} contribution(s) en retard.`, link: 'contributions.html' });
  }
  notifications.filter((n) => !n.read_at).forEach((n) => items.push({
    icon: icon('bell'), text: `<strong>${escapeHtml(n.title)}</strong><br><span class="muted">${escapeHtml(n.body)} · ${relativeTime(n.created_at)}</span>`,
    link: n.link,
  }));

  if (!items.length) return emptyBlock('Aucune alerte.', icon('circle-check'));
  return items.slice(0, 6).map((a) => `
    <div class="alert-item">
      <span class="alert-icon">${a.icon}</span>
      <div>${a.text}${a.link ? ` <a href="${escapeHtml(a.link)}">Voir</a>` : ''}</div>
    </div>`).join('');
}
