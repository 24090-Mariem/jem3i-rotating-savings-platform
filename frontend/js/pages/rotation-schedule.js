import { initAppShell } from '../app.js';
import { $, $$, escapeHtml, getParam, toast, errorMessage, confirmModal, setLoading } from '../utils/helpers.js';
import { formatMoney, formatDate, ROTATION_LABELS, label } from '../utils/formatters.js';
import { requireGroupAccess, accessDeniedHtml } from '../utils/guards.js';
import { getGroup } from '../services/group.service.js';
import { getGroupMembers } from '../services/member.service.js';
import {
  getSchedule, setRotationOrder, confirmRotation, generateRandomRotation, markPayoutPaid,
  castVote, applyVoteResult, getVotes,
} from '../services/rotation.service.js';
import { statusBadge } from '../components/status-badge.js';
import { icon } from '../utils/icons.js';

const groupId = getParam('id');
let state = {};

const ctx = await initAppShell({ active: 'groups' });
if (ctx) await load();

async function load() {
  const page = $('#page');
  const access = await requireGroupAccess(groupId, ctx.user.id).catch(() => ({ allowed: false, reason: 'Groupe introuvable.' }));
  if (!access.allowed) { page.innerHTML = accessDeniedHtml(access.reason); return; }

  try {
    const [group, members, schedule] = await Promise.all([getGroup(groupId), getGroupMembers(groupId), getSchedule(groupId)]);
    const active = members.filter((m) => m.status === 'active');
    const locked = schedule.some((s) => ['approved', 'paid'].includes(s.payout_status));
    const planned = schedule.some((s) => s.payout_status === 'planned');

    // Ordre de travail : ordre planifié existant, puis les autres membres
    const plannedIds = schedule.filter((s) => s.beneficiary_member_id).map((s) => s.beneficiary_member_id);
    const order = [
      ...plannedIds.filter((id) => active.some((m) => m.id === id)),
      ...active.filter((m) => !plannedIds.includes(m.id)).map((m) => m.id),
    ];

    // Vote : prochain cycle sans bénéficiaire confirmé
    const voteCycle = group.rotation_method === 'vote'
      ? schedule.find((s) => !['approved', 'paid'].includes(s.payout_status))
      : null;
    const votes = voteCycle ? await getVotes(voteCycle.cycle_id) : [];

    state = { group, members, active, schedule, locked, planned, order, voteCycle, votes, isAdmin: access.isAdmin, membership: access.membership };
    render();
  } catch (err) {
    page.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

function memberName(id) {
  return state.members.find((m) => m.id === id)?.profile?.full_name || '—';
}

function render() {
  const { group, schedule, isAdmin, locked, planned, voteCycle } = state;
  const current = schedule.find((s) => s.cycle_status !== 'closed');

  $('#page').innerHTML = `
    <div class="page-header">
      <div>
        <a href="group-details.html?id=${groupId}" class="small">${icon('arrow-left')} ${escapeHtml(group.name)}</a>
        <h1>Calendrier de rotation</h1>
        <p>Méthode : <strong>${label(ROTATION_LABELS, group.rotation_method)}</strong> ·
          ${locked ? `${icon('lock')} Rotation confirmée et verrouillée` : planned ? `${icon('clock')} Rotation planifiée, en attente de confirmation` : 'Aucune rotation définie'}</p>
      </div>
    </div>

    ${isAdmin && !locked ? renderOrderEditor() : ''}
    ${voteCycle ? renderVote() : ''}

    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Cycle</th><th>Bénéficiaire</th><th class="num">Montant attendu</th><th>Date prévue</th><th>Méthode</th><th>Statut</th>${isAdmin ? '<th>Action</th>' : ''}</tr></thead>
        <tbody>
          ${schedule.map((s) => `
            <tr class="${s.cycle_id === current?.cycle_id ? 'cycle-current' : ''}">
              <td><strong>${s.cycle_number}</strong>${s.cycle_id === current?.cycle_id ? ' <span class="badge badge-primary">en cours</span>' : ''}</td>
              <td>${s.beneficiary_name ? `${escapeHtml(s.beneficiary_name)}${s.beneficiary_user_id === ctx.user.id ? ' <span class="muted">(vous)</span>' : ''}` : '<span class="muted">À définir</span>'}</td>
              <td class="num">${formatMoney(s.expected_amount, s.currency)}</td>
              <td>${formatDate(s.due_date)}</td>
              <td>${s.selection_method ? label(ROTATION_LABELS, s.selection_method) : '—'}</td>
              <td>${s.payout_status ? statusBadge(s.payout_status) : statusBadge(s.cycle_status)}</td>
              ${isAdmin ? `<td>${s.payout_status === 'approved'
                ? `<button class="btn btn-success btn-sm" data-paid="${s.cycle_id}">Marquer versé</button>` : ''}</td>` : ''}
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  bindEvents();
}

function renderOrderEditor() {
  const { order, planned, active } = state;
  return `
    <div class="card mb-4">
      <div class="card-header">
        <h3>Définir l'ordre des bénéficiaires</h3>
        <span class="muted small">${active.length} membre(s) actif(s)</span>
      </div>
      <p class="muted small">Utilisez les flèches pour ordonner les membres (position 1 = cycle 1), enregistrez,
        puis confirmez. Une rotation confirmée est verrouillée et journalisée.</p>
      <ol class="order-list" id="order-list">
        ${order.map((id, i) => `
          <li data-id="${id}">
            <span class="name">${escapeHtml(memberName(id))}</span>
            <button class="btn btn-outline btn-sm" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Monter">${icon('arrow-up')}</button>
            <button class="btn btn-outline btn-sm" data-down="${i}" ${i === order.length - 1 ? 'disabled' : ''} aria-label="Descendre">${icon('arrow-down')}</button>
          </li>`).join('')}
      </ol>
      <div class="row mt-4">
        <button class="btn btn-primary" id="save-order">${icon('save')} Enregistrer l'ordre</button>
        <button class="btn btn-outline" id="random-draw">${icon('shuffle')} Tirage au sort</button>
        <button class="btn btn-success" id="confirm-rotation" ${planned ? '' : 'disabled'}>${icon('lock')} Confirmer la rotation</button>
      </div>
    </div>`;
}

function renderVote() {
  const { voteCycle, votes, active, schedule, isAdmin, membership } = state;
  const taken = schedule.filter((s) => s.beneficiary_member_id && s.cycle_id !== voteCycle.cycle_id).map((s) => s.beneficiary_member_id);
  const candidates = active.filter((m) => !taken.includes(m.id));
  const myVote = votes.find((v) => v.voter_member_id === membership.id);
  const tally = candidates.map((m) => ({ m, count: votes.filter((v) => v.candidate_member_id === m.id).length }))
    .sort((a, b) => b.count - a.count);
  const total = votes.length || 1;

  return `
    <div class="card mb-4">
      <h3>${icon('vote')} Vote — bénéficiaire du cycle ${voteCycle.cycle_number}</h3>
      <p class="muted small">${votes.length} vote(s) sur ${active.length} membres. Chaque membre a une voix (modifiable jusqu'à la confirmation).</p>
      <div class="grid grid-2">
        <div>
          ${tally.map(({ m, count }) => `
            <div class="mb-4">
              <div class="row-between small"><span>${escapeHtml(m.profile?.full_name || '—')}</span><strong>${count}</strong></div>
              <div class="vote-bar"><span style="width:${Math.round((count / total) * 100)}%"></span></div>
            </div>`).join('')}
        </div>
        <div class="stack">
          <select class="input" id="vote-candidate">
            ${candidates.map((m) => `<option value="${m.id}" ${myVote?.candidate_member_id === m.id ? 'selected' : ''}>${escapeHtml(m.profile?.full_name || '—')}</option>`).join('')}
          </select>
          <button class="btn btn-accent" id="cast-vote">${myVote ? 'Modifier mon vote' : 'Voter'}</button>
          ${isAdmin ? `<button class="btn btn-primary" id="apply-vote" ${votes.length ? '' : 'disabled'}>Appliquer le résultat du vote</button>` : ''}
        </div>
      </div>
    </div>`;
}

function bindEvents() {
  const run = async (button, action, success) => {
    setLoading(button, true);
    try {
      await action();
      toast(success, 'success');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setLoading(button, false);
    }
  };

  $('#order-list')?.addEventListener('click', (e) => {
    const up = e.target.closest('[data-up]');
    const down = e.target.closest('[data-down]');
    if (!up && !down) return;
    const i = Number((up || down).dataset.up ?? (up || down).dataset.down);
    const j = up ? i - 1 : i + 1;
    [state.order[i], state.order[j]] = [state.order[j], state.order[i]];
    render();
  });

  $('#save-order')?.addEventListener('click', (e) =>
    run(e.currentTarget, () => setRotationOrder(groupId, state.order), 'Ordre enregistré. Pensez à confirmer la rotation.'));

  $('#random-draw')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const ok = await confirmModal({
      title: 'Lancer un tirage au sort ?',
      message: 'L\'ordre actuel sera remplacé par un ordre aléatoire. Le résultat est conservé dans l\'historique du groupe.',
      confirmText: 'Lancer le tirage',
    });
    if (ok) run(btn, () => generateRandomRotation(groupId), 'Tirage effectué et enregistré dans l\'historique.');
  });

  $('#confirm-rotation')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const ok = await confirmModal({
      title: 'Confirmer la rotation ?',
      message: 'Une fois confirmée, la rotation ne pourra plus être modifiée librement.',
      confirmText: 'Confirmer',
    });
    if (ok) run(btn, () => confirmRotation(groupId), 'Rotation confirmée');
  });

  $$('[data-paid]').forEach((btn) => btn.addEventListener('click', async () => {
    const ok = await confirmModal({
      title: 'Enregistrer le versement ?',
      message: 'Confirmez que le bénéficiaire a bien reçu la somme collectée pour ce cycle. Le cycle sera clôturé.',
      confirmText: 'Marquer comme versé',
    });
    if (ok) run(btn, () => markPayoutPaid(btn.dataset.paid), 'Versement enregistré');
  }));

  $('#cast-vote')?.addEventListener('click', (e) =>
    run(e.currentTarget, () => castVote(state.voteCycle.cycle_id, $('#vote-candidate').value), 'Vote enregistré'));

  $('#apply-vote')?.addEventListener('click', (e) =>
    run(e.currentTarget, () => applyVoteResult(state.voteCycle.cycle_id), 'Bénéficiaire désigné par le vote'));
}
