import { initAppShell } from '../app.js';
import { $, $$, escapeHtml, getParam, toast, errorMessage, emptyBlock, setLoading, promptModal } from '../utils/helpers.js';
import { formatDateTime } from '../utils/formatters.js';
import { requireGroupAccess, accessDeniedHtml } from '../utils/guards.js';
import { getGroup } from '../services/group.service.js';
import { getGroupContributions } from '../services/contribution.service.js';
import { getDisputes, createDispute, updateDisputeStatus } from '../services/dispute.service.js';
import { statusBadge } from '../components/status-badge.js';
import { icon } from '../utils/icons.js';
import { groupHeader, loadGroupCounts } from '../components/group-header.js';

const groupId = getParam('id');
const preselected = getParam('contribution');
// Le formulaire s'ouvre directement si l'on arrive depuis « Signaler un litige »
let formOpen = Boolean(preselected) || getParam('new') === '1';
let state = {};

const ctx = await initAppShell({ active: 'groups' });
if (ctx) await load();

async function load() {
  const page = $('#page');
  const access = await requireGroupAccess(groupId, ctx.user.id).catch(() => ({ allowed: false, reason: 'Groupe introuvable.' }));
  if (!access.allowed) { page.innerHTML = accessDeniedHtml(access.reason); return; }

  try {
    const disputesPromise = getDisputes(groupId);
    const contributionsPromise = getGroupContributions(groupId);
    const [group, disputes, contributions, counts] = await Promise.all([
      getGroup(groupId), disputesPromise, contributionsPromise,
      loadGroupCounts(groupId, {
        isAdmin: access.isAdmin, viewerId: ctx.user.id,
        have: { contributions: contributionsPromise, disputes: disputesPromise },
      }),
    ]);
    // Un membre signale ses propres contributions ; l'admin peut référencer n'importe laquelle
    const selectable = contributions.filter((c) => access.isAdmin || c.user_id === ctx.user.id || c.id === preselected);
    state = { group, disputes, contributions, selectable, counts, isAdmin: access.isAdmin };
    render();
  } catch (err) {
    page.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

function contributionLabel(id) {
  const c = state.contributions.find((x) => x.id === id);
  return c ? `${c.member_name} — cycle ${c.cycle_number}` : null;
}

function render() {
  const { group, disputes, selectable, isAdmin, counts } = state;
  const open = disputes.filter((d) => ['open', 'in_review'].includes(d.status)).length;

  $('#page').innerHTML = `
    ${groupHeader({ groupId, group, active: 'disputes', section: 'Litiges', counts })}
    <div class="sub-head">
      <div>
        <h2>Litiges</h2>
        <p>${isAdmin ? 'Examinez et résolvez les désaccords du groupe.' : 'Un paiement mal enregistré, un désaccord ? Prévenez le responsable du groupe.'}
          ${open ? ` · <strong>${open}</strong> en cours` : ''}</p>
      </div>
      <button class="btn ${formOpen ? 'btn-outline' : 'btn-primary'}" id="toggle-form" aria-expanded="${formOpen}" aria-controls="dispute-form">
        ${formOpen ? `${icon('x')} Fermer le formulaire` : `${icon('plus')} Signaler un litige`}</button>
    </div>
    <div class="disputes-layout ${formOpen ? '' : 'form-closed'}">
      <form class="card form" id="dispute-form" ${formOpen ? '' : 'hidden'}>
        <h3>Signaler un litige</h3>
        <div class="field">
          <label for="d-title">Sujet *</label>
          <input class="input" id="d-title" required maxlength="120" placeholder="Paiement envoyé mais marqué en retard">
        </div>
        <div class="field">
          <label for="d-contribution">Contribution concernée</label>
          <select class="input" id="d-contribution">
            <option value="">— Aucune —</option>
            ${selectable.map((c) => `<option value="${c.id}" ${c.id === preselected ? 'selected' : ''}>${escapeHtml(c.member_name)} — cycle ${c.cycle_number}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="d-description">Description *</label>
          <textarea class="input" id="d-description" required maxlength="2000" placeholder="Expliquez la situation (date, moyen de paiement, référence…)"></textarea>
        </div>
        <p class="hint muted small">Les pièces jointes pourront être ajoutées dans une prochaine version ; joignez la référence de transaction dans la description.</p>
        <span class="error-text" id="d-error" role="alert"></span>
        <button class="btn btn-primary" type="submit" id="d-submit">Envoyer au responsable</button>
      </form>

      <div class="stack" id="dispute-list">
        ${disputes.length ? disputes.map((d) => `
          <article class="card dispute-card status-${d.status}">
            <div class="row-between">
              <strong>${escapeHtml(d.title)}</strong>
              ${statusBadge(d.status)}
            </div>
            <p class="muted small">Ouvert par ${escapeHtml(d.opener?.full_name || '—')} · ${formatDateTime(d.created_at)}
              ${d.contribution_id && contributionLabel(d.contribution_id) ? ` · ${escapeHtml(contributionLabel(d.contribution_id))}` : ''}</p>
            <p>${escapeHtml(d.description)}</p>
            ${d.resolution ? `<div class="dispute-resolution"><strong>Réponse du responsable :</strong> ${escapeHtml(d.resolution)}
              ${d.resolved_at ? `<span class="muted"> · ${formatDateTime(d.resolved_at)}</span>` : ''}</div>` : ''}
            ${isAdmin && ['open', 'in_review'].includes(d.status) ? `
              <div class="row mt-4">
                ${d.status === 'open' ? `<button class="btn btn-outline btn-sm" data-review="${d.id}">Mettre en examen</button>` : ''}
                <button class="btn btn-success btn-sm" data-resolve="${d.id}">Résoudre</button>
                <button class="btn btn-danger btn-sm" data-reject="${d.id}">Rejeter</button>
                ${d.contribution_id ? `<a class="btn btn-ghost btn-sm" href="contribution-details.html?id=${d.contribution_id}">Voir la contribution</a>` : ''}
              </div>` : ''}
          </article>`).join('')
        : `<div class="card">${emptyBlock(isAdmin ? 'Aucun litige dans ce groupe.' : 'Vous n\'avez signalé aucun litige.', icon('scale'))}</div>`}
      </div>
    </div>`;

  bindEvents();
}

function bindEvents() {
  $('#toggle-form').addEventListener('click', () => {
    formOpen = !formOpen;
    render();
    if (formOpen) $('#d-title').focus();
  });
  $('#dispute-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = $('#d-title').value.trim();
    const description = $('#d-description').value.trim();
    $('#d-error').textContent = '';
    if (title.length < 3) { $('#d-error').textContent = 'Indiquez un sujet (3 caractères minimum).'; $('#d-title').focus(); return; }
    if (description.length < 3) { $('#d-error').textContent = 'Décrivez la situation.'; $('#d-description').focus(); return; }
    const btn = $('#d-submit');
    setLoading(btn, true, 'Envoi…');
    try {
      await createDispute({
        groupId, userId: ctx.user.id, contributionId: $('#d-contribution').value, title, description,
      });
      toast('Litige signalé. Le responsable a été notifié.', 'success');
      formOpen = false;
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setLoading(btn, false);
    }
  });

  $$('[data-review]').forEach((btn) => btn.addEventListener('click', async () => {
    try {
      await updateDisputeStatus(btn.dataset.review, 'in_review');
      toast('Litige en examen', 'success');
      await load();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }));

  const close = (status, title) => async (e) => {
    const id = e.currentTarget.dataset.resolve || e.currentTarget.dataset.reject;
    const resolution = await promptModal({
      title, label: 'Explication (visible par le membre)', confirmText: 'Valider', danger: status === 'rejected',
    });
    if (!resolution) return;
    try {
      await updateDisputeStatus(id, status, resolution);
      toast('Litige mis à jour', 'success');
      await load();
    } catch (err) { toast(errorMessage(err), 'error'); }
  };
  $$('[data-resolve]').forEach((btn) => btn.addEventListener('click', close('resolved', 'Résoudre le litige')));
  $$('[data-reject]').forEach((btn) => btn.addEventListener('click', close('rejected', 'Rejeter le litige')));
}
