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
import { groupHeader, loadGroupCounts } from '../components/group-header.js';
import { rotationRing, ringLegend } from '../components/rotation-ring.js';

const groupId = getParam('id');
let state = {};

const ctx = await initAppShell({ active: 'groups' });
if (ctx) await load();

async function load() {
  const page = $('#page');
  const access = await requireGroupAccess(groupId, ctx.user.id).catch(() => ({ allowed: false, reason: 'Groupe introuvable.' }));
  if (!access.allowed) { page.innerHTML = accessDeniedHtml(access.reason); return; }

  try {
    const membersPromise = getGroupMembers(groupId);
    const [group, members, schedule, counts] = await Promise.all([
      getGroup(groupId), membersPromise, getSchedule(groupId),
      loadGroupCounts(groupId, { isAdmin: access.isAdmin, viewerId: ctx.user.id, have: { members: membersPromise } }),
    ]);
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
    state = {
      group, members, active, schedule, locked, planned, order, voteCycle, votes, counts,
      dirty: false, isAdmin: access.isAdmin, membership: access.membership,
    };
    render();
  } catch (err) {
    page.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

function memberName(id) {
  return state.members.find((m) => m.id === id)?.profile?.full_name || '—';
}

function render() {
  const { group, schedule, isAdmin, locked, planned, voteCycle, counts } = state;
  const current = schedule.find((s) => s.cycle_status !== 'closed');
  $('#page').innerHTML = `
    ${groupHeader({ groupId, group, active: 'rotation', section: 'Rotation', counts })}
    <div class="sub-head">
      <div>
        <h2>Calendrier de rotation</h2>
        <p>Méthode : <strong>${label(ROTATION_LABELS, group.rotation_method)}</strong> ·
          ${locked ? `${icon('lock')} Rotation confirmée et verrouillée` : planned ? `${icon('clock')} Rotation planifiée, en attente de confirmation` : 'Aucune rotation définie'}</p>
      </div>
    </div>
    ${schedule.length ? `
      <section class="card mb-4">
        <div class="ring-card">
          <div>${rotationRing(schedule, { userId: ctx.user.id })}${ringLegend()}</div>
          <div>${renderRingSummary(current)}</div>
        </div>
      </section>` : ''}
    ${isAdmin && !locked ? renderOrderEditor() : ''}
    ${voteCycle ? renderVote() : ''}
    <h3 class="mt-5">Tous les cycles</h3>
    <div class="table-wrap cards-on-mobile">
      <table class="table">
        <thead><tr><th>Cycle</th><th>Bénéficiaire</th><th class="num">Montant attendu</th><th>Date prévue</th><th>Méthode</th><th>Statut</th>${isAdmin ? '<th>Action</th>' : ''}</tr></thead>
        <tbody>
          ${schedule.map((s) => `
            <tr class="${s.cycle_id === current?.cycle_id ? 'cycle-current' : ''}" ${s.cycle_id === current?.cycle_id ? 'aria-current="step"' : ''}>
              <td class="cell-main"><strong>Cycle ${s.cycle_number}</strong>${s.cycle_id === current?.cycle_id ? ' <span class="badge badge-accent">en cours</span>' : ''}</td>
              <td data-label="Bénéficiaire">${s.beneficiary_name ? `${escapeHtml(s.beneficiary_name)}${s.beneficiary_user_id === ctx.user.id ? ' <span class="muted">(vous)</span>' : ''}` : '<span class="muted">À définir</span>'}</td>
              <td class="num" data-label="Montant">${formatMoney(s.expected_amount, s.currency)}</td>
              <td data-label="Date prévue">${formatDate(s.due_date)}</td>
              <td data-label="Méthode">${s.selection_method ? label(ROTATION_LABELS, s.selection_method) : '—'}</td>
              <td class="cell-status">${s.payout_status ? statusBadge(s.payout_status) : statusBadge(s.cycle_status)}</td>
              ${isAdmin ? `<td class="cell-action">${s.payout_status === 'approved'
                ? `<button class="btn btn-success btn-sm" data-paid="${s.cycle_id}">Marquer versé</button>` : ''}</td>` : ''}
            </tr>`).join('')}
        </tbody>
      </table>
    </div>`;

  bindEvents();
}

function renderRingSummary(current) {
  const { schedule } = state;
  const mine = schedule.find((c) => c.beneficiary_user_id === ctx.user.id);
  const done = schedule.filter((c) => c.cycle_status === 'closed' || c.payout_status === 'paid').length;
  return `
    <dl class="info-grid">
      <div><dt>Reçoit ce tour</dt><dd>${current ? escapeHtml(current.beneficiary_name || 'À définir') : 'Rotation terminée'}</dd></div>
      <div><dt>Date prévue</dt><dd>${current ? formatDate(current.due_date) : '—'}</dd></div>
      <div><dt>Votre tour</dt><dd>${mine ? `Cycle ${mine.cycle_number} · ${formatDate(mine.due_date)}` : '<span class="muted">Pas encore attribué</span>'}</dd></div>
      <div><dt>Avancement</dt><dd>${done} / ${schedule.length} versements effectués</dd></div>
    </dl>`;
}

// Étapes : ① ordonner → ② enregistrer → ③ confirmer
function stepState() {
  const { planned, dirty } = state;
  if (dirty) return 2;
  if (planned) return 3;
  return 1;
}

function renderOrderEditor() {
  const { order, active } = state;
  const step = stepState();
  const cls = (n) => (n < step ? 'done' : n === step ? 'current' : '');
  const confirmHint = step === 2
    ? 'Enregistrez d\'abord l\'ordre modifié pour pouvoir le confirmer.'
    : step === 1 ? 'Ordonnez les membres puis enregistrez : la confirmation sera alors possible.' : '';
  return `
    <div class="card mb-4">
      <div class="card-header">
        <h3>Définir l'ordre des bénéficiaires</h3>
        <span class="muted small">${active.length} membre(s) actif(s)</span>
      </div>
      <ol class="steps-indicator" aria-label="Étapes">
        <li class="${cls(1)}" ${step === 1 ? 'aria-current="step"' : ''}>Ordonner</li>
        <li class="${cls(2)}" ${step === 2 ? 'aria-current="step"' : ''}>Enregistrer</li>
        <li class="${cls(3)}" ${step === 3 ? 'aria-current="step"' : ''}>Confirmer</li>
      </ol>
      <p class="muted small" id="order-help">Glissez-déposez les membres (ou utilisez les flèches) : position 1 = cycle 1.
        Une rotation confirmée est verrouillée et journalisée.</p>
      <ol class="order-list" id="order-list" aria-describedby="order-help">
        ${order.map((id, i) => `
          <li data-id="${id}" data-index="${i}" draggable="true">
            <span class="grip" aria-hidden="true">${icon('grip')}</span>
            <span class="name">${escapeHtml(memberName(id))}</span>
            <button class="btn btn-outline btn-sm" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Monter ${escapeHtml(memberName(id))}">${icon('arrow-up')}</button>
            <button class="btn btn-outline btn-sm" data-down="${i}" ${i === order.length - 1 ? 'disabled' : ''} aria-label="Descendre ${escapeHtml(memberName(id))}">${icon('arrow-down')}</button>
          </li>`).join('')}
      </ol>
      <div class="row mt-4">
        <button class="btn ${step === 2 ? 'btn-primary' : 'btn-outline'}" id="save-order" ${step === 3 ? 'disabled' : ''}>${icon('save')} Enregistrer l'ordre</button>
        <button class="btn btn-outline" id="random-draw">${icon('shuffle')} Tirage au sort</button>
        <button class="btn ${step === 3 ? 'btn-success' : 'btn-outline'}" id="confirm-rotation" ${step === 3 ? '' : 'disabled'} ${confirmHint ? 'aria-describedby="confirm-hint"' : ''}>${icon('lock')} Confirmer la rotation</button>
      </div>
      ${confirmHint ? `<p class="hint-inline mt-4" id="confirm-hint">${icon('info')} ${confirmHint}</p>` : ''}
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
          <label class="sr-only" for="vote-candidate">Votre choix</label>
          <select class="input" id="vote-candidate">
            ${candidates.map((m) => `<option value="${m.id}" ${myVote?.candidate_member_id === m.id ? 'selected' : ''}>${escapeHtml(m.profile?.full_name || '—')}</option>`).join('')}
          </select>
          <button class="btn btn-primary" id="cast-vote">${myVote ? 'Modifier mon vote' : 'Voter'}</button>
          ${isAdmin ? `<button class="btn btn-outline" id="apply-vote" ${votes.length ? '' : 'disabled'}>Appliquer le résultat du vote</button>` : ''}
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
    state.dirty = true;
    render();
    // Garde le focus sur le même membre après le déplacement
    const li = $(`#order-list li[data-index="${j}"]`);
    (li?.querySelector(`[data-${up ? 'up' : 'down'}]:not([disabled])`) || li?.querySelector('button:not([disabled])'))?.focus();
  });

  // Glisser-déposer (souris) ; les flèches restent pour le clavier et le tactile
  const list = $('#order-list');
  if (list) {
    let from = null;
    list.addEventListener('dragstart', (e) => {
      const li = e.target.closest('li');
      if (!li) return;
      from = Number(li.dataset.index);
      li.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', String(from));
    });
    list.addEventListener('dragover', (e) => {
      const li = e.target.closest('li');
      if (!li || from === null) return;
      e.preventDefault();
      $$('#order-list li').forEach((x) => x.classList.toggle('drop-target', x === li));
    });
    list.addEventListener('dragend', () => {
      from = null;
      $$('#order-list li').forEach((x) => x.classList.remove('dragging', 'drop-target'));
    });
    list.addEventListener('drop', (e) => {
      const li = e.target.closest('li');
      if (!li || from === null) return;
      e.preventDefault();
      const to = Number(li.dataset.index);
      if (to !== from) {
        const [id] = state.order.splice(from, 1);
        state.order.splice(to, 0, id);
        state.dirty = true;
      }
      from = null;
      render();
    });
  }

  $('#save-order')?.addEventListener('click', (e) =>
    run(e.currentTarget, () => setRotationOrder(groupId, state.order), 'Ordre enregistré. Dernière étape : confirmez la rotation.'));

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
