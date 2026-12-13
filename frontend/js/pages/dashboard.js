import { initAppShell } from '../app.js';
import { $, escapeHtml, toast, errorMessage, emptyBlock } from '../utils/helpers.js';
import { formatMoney, formatDate, relativeTime, daysUntil } from '../utils/formatters.js';
import { getDashboardStats, getMyGroups } from '../services/group.service.js';
import {
  getMyContributions, getGroupContributions, runAutomations, countAwaitingReview,
} from '../services/contribution.service.js';
import { getNotifications } from '../services/notification.service.js';
import { respondMembership } from '../services/member.service.js';
import { groupCard } from '../components/group-card.js';
import { statusBadge } from '../components/status-badge.js';
import { icon } from '../utils/icons.js';

const ctx = await initAppShell({ active: 'dashboard' });
if (ctx) await render();

async function render() {
  const page = $('#page');

  let stats, groups, contributions, notifications;
  try {
    // Détection des retards + rappels AVANT la lecture : les statistiques et les
    // statuts affichés tiennent compte des retards détectés à cette visite.
    await runAutomations();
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
  const review = await loadReview(stats, activeGroups);
  const next = nextAction({ review, upcoming, activeGroups });

  page.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Tableau de bord</h1>
        <p>Vue d'ensemble de vos tontines</p>
      </div>
      <div class="actions">
        <a class="btn btn-outline" href="create-group.html">${icon('plus')} Créer un groupe</a>
      </div>
    </div>

    ${renderNextAction(next)}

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

    ${review.total > 0 && next.kind !== 'review' ? `
      <div class="alert alert-info mb-4">
        ${icon('file-text')} <strong>${review.total}</strong> justificatif(s) attendent votre vérification.
        <a href="${review.link}">Vérifier maintenant ${icon('arrow-right')}</a>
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

    <div class="dashboard-grid">
      <div class="stack">
        <section class="card">
          <div class="card-header"><h2>Mes groupes actifs</h2><a href="my-groups.html" class="small">Tout voir</a></div>
          ${activeGroups.length
            ? `<div class="grid grid-2">${activeGroups.slice(0, 4).map(groupCard).join('')}</div>`
            : emptyBlock('Vous ne participez encore à aucune tontine.', icon('users'))}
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
          <h2>Alertes et notifications</h2>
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

// Justificatifs à vérifier, groupe par groupe, avec la règle unique countAwaitingReview.
// On ne charge les contributions des groupes gérés que si le serveur en signale.
// Le lien mène au groupe qui en a le plus (et non au premier groupe géré).
async function loadReview(stats, groups) {
  const none = { total: 0, groups: [], link: 'my-groups.html' };
  if (!(stats.to_review > 0)) return none;
  const managed = groups.filter((g) => g.role === 'admin');
  const perGroup = await Promise.all(managed.map(async (g) => {
    try {
      return { group: g, count: countAwaitingReview(await getGroupContributions(g.group_id), ctx.user.id) };
    } catch {
      return { group: g, count: 0 };
    }
  }));
  const withReview = perGroup.filter((x) => x.count > 0).sort((a, b) => b.count - a.count);
  if (!withReview.length) return none;
  const top = withReview[0].group;
  return {
    total: withReview.reduce((sum, x) => sum + x.count, 0),
    groups: withReview,
    link: `contributions.html?id=${top.group_id}&filter=submitted`,
  };
}

function renderAlerts(atRisk, notifications, stats) {
  const items = [];
  atRisk.forEach((g) => items.push({
    icon: icon('shield-alert', 'icon-alert'), text: `« ${escapeHtml(g.name)} » est à risque (cotisation en retard ou litige ouvert).`,
    link: `group-details.html?id=${g.group_id}`,
  }));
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

// ---------- « Que dois-je faire maintenant ? » ----------
// Une seule action, la plus urgente, mise en avant en haut de page.
function nextAction({ review, upcoming, activeGroups }) {
  const toPay = upcoming.filter((c) => c.status !== 'submitted');
  // Même statut que les badges (effective_status) pour décider qu'une cotisation est en retard
  const late = toPay.find((c) => c.effective_status === 'late');
  if (late) return { kind: 'late', c: late };
  if (review.total > 0) return { kind: 'review', count: review.total, groups: review.groups, link: review.link };
  if (toPay[0]) return { kind: 'pay', c: toPay[0] };
  if (!activeGroups.length) return { kind: 'start' };
  const waiting = upcoming.find((c) => c.status === 'submitted');
  if (waiting) return { kind: 'waiting', c: waiting };
  return { kind: 'ok' };
}

function renderNextAction(next) {
  const card = (label, title, sub, actions, cls = '') => `
    <section class="card next-action mb-4 ${cls}" aria-labelledby="next-title">
      <div>
        <div class="next-label">${label}</div>
        <div class="next-title" id="next-title">${title}</div>
        ${sub ? `<div class="next-sub">${sub}</div>` : ''}
      </div>
      ${actions ? `<div class="row">${actions}</div>` : ''}
    </section>`;
  const payLink = (c) => `<a class="btn btn-primary btn-lg" href="contribution-details.html?id=${c.id}">${icon('credit-card')} Payer maintenant</a>`;

  switch (next.kind) {
    case 'late': {
      const d = -daysUntil(next.c.due_date);
      return card('En retard', `<strong>${formatMoney(next.c.expected_amount, next.c.currency)}</strong> à verser à « ${escapeHtml(next.c.group_name)} »`,
        `Cycle ${next.c.cycle_number} · échéance dépassée${d > 0 ? ` depuis ${d} jour${d > 1 ? 's' : ''}` : ''} (${formatDate(next.c.due_date)})`, payLink(next.c));
    }
    case 'review': {
      const [first, ...others] = next.groups;
      const where = `Dans « ${escapeHtml(first.group.name)} »${others.length ? ` et ${others.length} autre${others.length > 1 ? 's' : ''} groupe${others.length > 1 ? 's' : ''}` : ''}.`;
      return card('À faire', `<strong>${next.count}</strong> justificatif${next.count > 1 ? 's' : ''} attend${next.count > 1 ? 'ent' : ''} votre vérification`,
        `${where} Les membres attendent votre validation pour que leur cotisation soit confirmée.`,
        `<a class="btn btn-primary btn-lg" href="${next.link}">${icon('file-text')} Vérifier maintenant</a>`);
    }
    case 'pay': {
      const d = daysUntil(next.c.due_date);
      const when = d === 0 ? 'aujourd\'hui' : `dans ${d} jour${d > 1 ? 's' : ''}`;
      return card('Prochaine cotisation', `<strong>${formatMoney(next.c.expected_amount, next.c.currency)}</strong> pour « ${escapeHtml(next.c.group_name)} »`,
        `Cycle ${next.c.cycle_number} · à payer avant le ${formatDate(next.c.due_date)} (${when})`, payLink(next.c));
    }
    case 'start':
      return card('Pour commencer', 'Créez votre tontine ou rejoignez-en une',
        'Le responsable de votre groupe peut vous transmettre un code d\'invitation.',
        `<a class="btn btn-primary btn-lg" href="create-group.html">${icon('plus')} Créer un groupe</a>
         <a class="btn btn-outline btn-lg" href="my-groups.html#join">J'ai un code</a>`);
    case 'waiting':
      return card('En vérification', `Votre justificatif pour « ${escapeHtml(next.c.group_name)} » est en cours de vérification`,
        'Vous serez notifié dès que le responsable l\'aura confirmé.',
        `<a class="btn btn-outline" href="contribution-details.html?id=${next.c.id}">Voir</a>`);
    default:
      return card('Tout est en ordre', 'Vous êtes à jour de vos cotisations', 'Aucun paiement en attente pour le moment.', '', 'is-ok');
  }
}
