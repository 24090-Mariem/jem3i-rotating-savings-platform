import { initAppShell } from '../app.js';
import { $, $$, escapeHtml, getParam, errorMessage, emptyBlock } from '../utils/helpers.js';
import { formatMoney, formatDate } from '../utils/formatters.js';
import { requireGroupAccess, accessDeniedHtml } from '../utils/guards.js';
import { getGroup } from '../services/group.service.js';
import {
  getGroupContributions, getMyContributions, runAutomations, canReviewContribution,
} from '../services/contribution.service.js';
import { statusBadge } from '../components/status-badge.js';
import { icon } from '../utils/icons.js';
import { groupHeader, loadGroupCounts } from '../components/group-header.js';

const FILTERS = {
  all: { label: 'Toutes', test: () => true },
  confirmed: { label: 'Confirmées', test: (c) => c.status === 'confirmed' },
  submitted: { label: 'En vérification', test: (c) => c.status === 'submitted' },
  rejected: { label: 'Rejetées', test: (c) => c.status === 'rejected' },
  late: { label: 'En retard', test: (c) => c.effective_status === 'late' },
  unpaid: { label: 'Non payées', test: (c) => c.effective_status === 'unpaid' },
};

const groupId = getParam('id');
let state = { filter: FILTERS[getParam('filter')] ? getParam('filter') : 'all', mineOnly: getParam('mine') === '1' };

const ctx = await initAppShell({ active: groupId ? 'groups' : 'contributions' });
if (ctx) {
  await runAutomations();
  if (groupId) await loadGroup();
  else await loadMine();
}

// ---------- Vue d'un groupe : toutes les contributions ----------
async function loadGroup() {
  const page = $('#page');
  const access = await requireGroupAccess(groupId, ctx.user.id).catch(() => ({ allowed: false, reason: 'Groupe introuvable.' }));
  if (!access.allowed) { page.innerHTML = accessDeniedHtml(access.reason); return; }

  try {
    // Les compteurs des onglets partent en même temps que le chargement principal
    const rowsPromise = getGroupContributions(groupId);
    const [group, rows, counts] = await Promise.all([
      getGroup(groupId),
      rowsPromise,
      loadGroupCounts(groupId, { isAdmin: access.isAdmin, viewerId: ctx.user.id, have: { contributions: rowsPromise } }),
    ]);
    const cycles = [...new Set(rows.map((r) => r.cycle_number))].sort((a, b) => a - b);
    // Cycle par défaut : celui dont l'échéance est la plus proche (sinon le dernier)
    const today = new Date().toISOString().slice(0, 10);
    const current = rows.filter((r) => r.due_date >= today).sort((a, b) => a.due_date.localeCompare(b.due_date))[0]?.cycle_number
      ?? cycles[cycles.length - 1];
    // Filtre "à vérifier" : afficher tous les cycles
    const defaultCycle = state.filter === 'all' && !state.mineOnly ? String(current ?? 'all') : 'all';
    state = { ...state, group, rows, cycles, cycle: defaultCycle, isAdmin: access.isAdmin, counts };
    renderGroup();
  } catch (err) {
    page.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

function renderGroup() {
  const { group, rows, cycles, cycle, filter, isAdmin, mineOnly, counts } = state;
  const scoped = rows.filter((r) => (cycle === 'all' || String(r.cycle_number) === cycle)
    && (!mineOnly || r.user_id === ctx.user.id)
    && r.member_status === 'active');
  const visible = scoped.filter(FILTERS[filter].test);
  const expected = scoped.reduce((s, r) => s + Number(r.expected_amount), 0);
  const confirmed = scoped.filter((r) => r.status === 'confirmed').reduce((s, r) => s + Number(r.expected_amount), 0);
  const pct = expected ? Math.round((confirmed / expected) * 100) : 0;

  $('#page').innerHTML = `
    ${groupHeader({ groupId, group, active: 'contributions', section: 'Contributions', counts })}
    <div class="sub-head">
      <div>
        <h2>Contributions</h2>
        <p>${isAdmin ? 'Suivez et vérifiez les paiements de votre groupe.' : 'Statut des paiements du groupe (transparence).'}</p>
      </div>
    </div>

    <div class="card mb-4">
      <div class="row-between">
        <div><strong>${formatMoney(confirmed, group.currency)}</strong> confirmés sur ${formatMoney(expected, group.currency)} attendus</div>
        <strong>${pct} %</strong>
      </div>
      <div class="progress mt-4" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Part collectée"><span style="width:${pct}%"></span></div>
    </div>

    <div class="contrib-toolbar">
      <div class="chips" id="filters" role="group" aria-label="Filtrer par statut">
        ${Object.entries(FILTERS).map(([key, f]) => `<button type="button" class="chip ${key === filter ? 'active' : ''}" aria-pressed="${key === filter}" data-filter="${key}">${f.label} (${scoped.filter(f.test).length})</button>`).join('')}
      </div>
      <div class="row">
        <label class="checkbox"><input type="checkbox" id="mine-only" ${mineOnly ? 'checked' : ''}> Mes contributions</label>
        <select class="input" id="cycle-select" aria-label="Cycle">
          <option value="all" ${cycle === 'all' ? 'selected' : ''}>Tous les cycles</option>
          ${cycles.map((n) => `<option value="${n}" ${String(n) === cycle ? 'selected' : ''}>Cycle ${n}</option>`).join('')}
        </select>
      </div>
    </div>

    ${visible.length ? `
      <div class="table-wrap cards-on-mobile">
        <table class="table">
          <thead><tr><th>Membre</th><th>Cycle</th><th class="num">Montant attendu</th><th>Statut</th><th>Échéance</th><th>Action</th></tr></thead>
          <tbody>
            ${visible.map((c) => `
              <tr>
                <td class="cell-main">${escapeHtml(c.member_name)}${c.user_id === ctx.user.id ? ' <span class="muted">(vous)</span>' : ''}</td>
                <td data-label="Cycle">${c.cycle_number}</td>
                <td class="num" data-label="Montant">${formatMoney(c.expected_amount, c.currency)}</td>
                <td class="cell-status">${statusBadge(c.effective_status)}</td>
                <td data-label="Échéance">${formatDate(c.due_date)}</td>
                <td class="cell-action">${actionButton(c, isAdmin)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>` : `<div class="card">${emptyBlock('Aucune contribution pour ce filtre.', icon('search'))}</div>`}`;

  $('#filters').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    state.filter = chip.dataset.filter;
    renderGroup();
  });
  $('#cycle-select').addEventListener('change', (e) => { state.cycle = e.target.value; renderGroup(); });
  $('#mine-only').addEventListener('change', (e) => { state.mineOnly = e.target.checked; renderGroup(); });
}

function actionButton(c, isAdmin) {
  const href = `contribution-details.html?id=${c.id}`;
  // On ne vérifie pas son propre justificatif (bouton « Voir » à la place)
  if (isAdmin && canReviewContribution(c, ctx.user.id)) {
    return `<a class="btn btn-primary btn-sm" href="${href}">Vérifier</a>`;
  }
  if (c.user_id === ctx.user.id && ['unpaid', 'rejected', 'late'].includes(c.status)) {
    return `<a class="btn btn-primary btn-sm" href="${href}">${icon('credit-card')} Payer</a>`;
  }
  return `<a class="btn btn-outline btn-sm" href="${href}">Voir</a>`;
}

// ---------- Vue personnelle : mes contributions dans tous les groupes ----------
async function loadMine() {
  try {
    const rows = (await getMyContributions(ctx.user.id)).filter((r) => r.member_status === 'active');
    state = { ...state, rows };
    renderMine();
  } catch (err) {
    $('#page').innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

function renderMine() {
  const { rows, filter } = state;
  const visible = rows.filter(FILTERS[filter].test);
  const totalConfirmed = rows.filter((r) => r.status === 'confirmed').reduce((s, r) => s + Number(r.expected_amount), 0);
  const toPay = rows.filter((r) => r.status !== 'confirmed' && r.status !== 'submitted');

  $('#page').innerHTML = `
    <div class="page-header">
      <div>
        <h1>Mes contributions</h1>
        <p>Vos obligations dans toutes vos tontines</p>
      </div>
    </div>

    <section class="grid grid-3 mb-4">
      <div class="card stat-card highlight"><span class="stat-label">Total confirmé</span><span class="stat-value">${formatMoney(totalConfirmed)}</span></div>
      <div class="card stat-card"><span class="stat-label">À payer</span><span class="stat-value">${toPay.length}</span></div>
      <div class="card stat-card"><span class="stat-label">En retard</span><span class="stat-value">${rows.filter((r) => r.effective_status === 'late').length}</span></div>
    </section>

    <div class="contrib-toolbar">
      <div class="chips" id="filters" role="group" aria-label="Filtrer par statut">
        ${Object.entries(FILTERS).map(([key, f]) => `<button type="button" class="chip ${key === filter ? 'active' : ''}" aria-pressed="${key === filter}" data-filter="${key}">${f.label} (${rows.filter(f.test).length})</button>`).join('')}
      </div>
    </div>

    ${visible.length ? `
      <div class="table-wrap cards-on-mobile">
        <table class="table">
          <thead><tr><th>Groupe</th><th>Cycle</th><th class="num">Montant</th><th>Statut</th><th>Échéance</th><th>Action</th></tr></thead>
          <tbody>
            ${visible.map((c) => `
              <tr>
                <td class="cell-main"><a href="group-details.html?id=${c.group_id}">${escapeHtml(c.group_name)}</a></td>
                <td data-label="Cycle">${c.cycle_number}</td>
                <td class="num" data-label="Montant">${formatMoney(c.expected_amount, c.currency)}</td>
                <td class="cell-status">${statusBadge(c.effective_status)}</td>
                <td data-label="Échéance">${formatDate(c.due_date)}</td>
                <td class="cell-action">${actionButton(c, false)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>` : `<div class="card">${emptyBlock(rows.length ? 'Aucune contribution pour ce filtre.' : 'Aucune contribution : rejoignez ou créez un groupe.', icon('wallet'))}</div>`}`;

  $$('#filters .chip').forEach((chip) => chip.addEventListener('click', () => {
    state.filter = chip.dataset.filter;
    renderMine();
  }));
}
