import { initAppShell } from '../app.js';
import {
  $, $$, escapeHtml, getParam, toast, errorMessage, emptyBlock, openModal, confirmModal,
  setLoading, copyToClipboard, modalFieldError,
} from '../utils/helpers.js';
import {
  formatMoney, formatDate, formatDateTime, FREQUENCY_LABELS, ROTATION_LABELS, AUDIT_LABELS, label,
} from '../utils/formatters.js';
import { isEmail } from '../utils/validators.js';
import { requireGroupAccess, accessDeniedHtml } from '../utils/guards.js';
import { getGroup, updateGroup, getGroupHealth, getAuditLog } from '../services/group.service.js';
import { getGroupMembers, respondMembership, removeMember } from '../services/member.service.js';
import { getInvites, createInvite, inviteByEmail } from '../services/invitation.service.js';
import { getGroupContributions, countAwaitingReview } from '../services/contribution.service.js';
import { getSchedule } from '../services/rotation.service.js';
import { getDisputes } from '../services/dispute.service.js';
import { statusBadge, roleBadge, healthBadge } from '../components/status-badge.js';
import { memberRow } from '../components/member-card.js';
import { groupHeader, moreMenu, computeCounts } from '../components/group-header.js';
import { rotationRing, ringLegend } from '../components/rotation-ring.js';
import { icon } from '../utils/icons.js';

const groupId = getParam('id');
let state = {};

const ctx = await initAppShell({ active: 'groups' });
if (ctx) await load();

async function load() {
  const page = $('#page');
  const access = await requireGroupAccess(groupId, ctx.user.id).catch(() => ({ allowed: false, reason: 'Groupe introuvable.' }));
  if (!access.allowed) {
    page.innerHTML = accessDeniedHtml(access.reason);
    return;
  }

  try {
    const [group, members, contributions, schedule, health, disputes, invites] = await Promise.all([
      getGroup(groupId),
      getGroupMembers(groupId),
      getGroupContributions(groupId),
      getSchedule(groupId),
      getGroupHealth(groupId),
      getDisputes(groupId).catch(() => []),
      access.isAdmin ? getInvites(groupId) : [],
    ]);
    state = { group, members, contributions, schedule, health, disputes, invites, ...access };
    render();
  } catch (err) {
    page.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

// Cycle courant = premier cycle non clôturé
function currentCycle() {
  return state.schedule.find((c) => c.cycle_status !== 'closed') || state.schedule[state.schedule.length - 1];
}

function render() {
  const { group, members, contributions, isAdmin, health } = state;
  const active = members.filter((m) => m.status === 'active');
  const admin = members.find((m) => m.role === 'admin');
  const cycle = currentCycle();
  const cycleContribs = contributions.filter((c) => c.cycle_number === cycle?.cycle_number && c.member_status === 'active');
  const expected = cycleContribs.reduce((s, c) => s + Number(c.expected_amount), 0);
  const confirmed = cycleContribs.filter((c) => c.status === 'confirmed').reduce((s, c) => s + Number(c.expected_amount), 0);
  const pending = cycleContribs.filter((c) => c.status !== 'confirmed').length;
  // Règle unique (contribution.service.js) : mêmes chiffres que le tableau de bord et les onglets
  const toReview = isAdmin ? countAwaitingReview(contributions, ctx.user.id) : 0;
  const inReview = contributions.filter((c) => c.status === 'submitted' && c.member_status === 'active').length;
  const myCurrent = cycleContribs.find((c) => c.user_id === ctx.user.id);
  const initialTab = ['overview', 'members', 'history'].includes(getParam('tab')) ? getParam('tab') : 'overview';

  const counts = computeCounts({ members, contributions, disputes: state.disputes, isAdmin, viewerId: ctx.user.id });
  const meta = `
    ${statusBadge(group.status)} ${healthBadge(health)} ${roleBadge(state.membership.role)}
    <span>${icon('user')} Responsable : <strong>${escapeHtml(admin?.profile?.full_name || '—')}</strong></span>
    <span>${icon('users')} ${active.length} / ${group.max_members} membres</span>`;

  // Une seule action principale visible, le reste dans le menu « ⋯ »
  let primary;
  let secondary;
  if (isAdmin) {
    primary = toReview
      ? `<a class="btn btn-primary" href="contributions.html?id=${groupId}&filter=submitted">${icon('file-text')} Vérifier les paiements (${toReview})</a>`
      : `<button class="btn btn-primary" id="invite-member">${icon('plus')} Inviter un membre</button>`;
    secondary = [
      toReview ? { label: 'Inviter un membre', icon: 'plus', id: 'invite-member' } : null,
      { label: 'Modifier le groupe', icon: 'pencil', id: 'edit-group' },
      { label: 'Gérer la rotation', icon: 'calendar', href: `rotation-schedule.html?id=${groupId}` },
      { label: 'Vérifier les paiements', icon: 'file-text', href: `contributions.html?id=${groupId}&filter=submitted` },
    ];
  } else {
    const mustPay = myCurrent && !['confirmed', 'submitted'].includes(myCurrent.status);
    primary = mustPay
      ? `<a class="btn btn-primary" href="contribution-details.html?id=${myCurrent.id}">${icon('credit-card')} Payer ma cotisation</a>`
      : myCurrent?.status === 'submitted'
        ? `<a class="btn btn-outline" href="contribution-details.html?id=${myCurrent.id}">${icon('clock')} Justificatif en vérification</a>`
        : `<a class="btn btn-outline" href="rotation-schedule.html?id=${groupId}">${icon('calendar')} Voir la rotation</a>`;
    secondary = [
      { label: 'Mes contributions', icon: 'wallet', href: `contributions.html?id=${groupId}&mine=1` },
      { label: 'Voir la rotation', icon: 'calendar', href: `rotation-schedule.html?id=${groupId}` },
      { label: 'Signaler un litige', icon: 'triangle-alert', href: `disputes.html?id=${groupId}&new=1` },
    ];
  }

  $('#page').innerHTML = `
    ${groupHeader({ groupId, group, active: initialTab, meta, actions: primary + moreMenu(secondary), counts })}

    <section class="grid grid-4 mb-4">
      <div class="card stat-card">
        <span class="stat-label">Total attendu (cycle ${cycle?.cycle_number ?? '—'})</span>
        <span class="stat-value">${formatMoney(expected, group.currency)}</span>
        <span class="stat-sub">Échéance ${formatDate(cycle?.due_date)}</span>
      </div>
      <div class="card stat-card highlight">
        <span class="stat-label">Total confirmé</span>
        <span class="stat-value">${formatMoney(confirmed, group.currency)}</span>
        <span class="stat-sub">${expected ? Math.round((confirmed / expected) * 100) : 0} % collecté</span>
      </div>
      <div class="card stat-card">
        <span class="stat-label">Contributions en attente</span>
        <span class="stat-value">${pending}</span>
        <span class="stat-sub">${isAdmin ? `${toReview} justificatif(s) à vérifier` : `${inReview} en vérification`}</span>
      </div>
      <div class="card stat-card">
        <span class="stat-label">Bénéficiaire actuel</span>
        <span class="stat-value" style="font-size:1.2rem">${escapeHtml(cycle?.beneficiary_name || 'Non défini')}</span>
        <span class="stat-sub">${cycle?.payout_status ? statusBadge(cycle.payout_status) : '<a href="rotation-schedule.html?id=' + groupId + '">Définir la rotation</a>'}</span>
      </div>
    </section>

    <div class="tab-panel" data-panel="overview">${renderOverview(cycleContribs)}</div>
    <div class="tab-panel" data-panel="members" hidden>${renderMembers()}</div>
    <div class="tab-panel" data-panel="history" hidden><div class="card" id="history"></div></div>`;

  bindEvents();
  showTab(initialTab);
}

function renderOverview(cycleContribs) {
  const { group, isAdmin, invites, schedule } = state;
  const invite = invites.find((i) => !i.expires_at || new Date(i.expires_at) > new Date());
  const hasRotation = schedule.some((c) => c.beneficiary_name);
  return `
    ${schedule.length ? `
      <section class="card mb-4">
        <div class="card-header"><h2>Rotation des bénéficiaires</h2>
          <a class="small" href="rotation-schedule.html?id=${groupId}">${isAdmin && !hasRotation ? 'Définir l\'ordre' : 'Voir le calendrier'} ${icon('arrow-right')}</a></div>
        <div class="ring-card">
          <div>${rotationRing(schedule, { userId: ctx.user.id })}${ringLegend()}</div>
          <div>${renderRingSide()}</div>
        </div>
      </section>` : ''}
    <div class="grid grid-2">
      <div class="card">
        <h2>Paramètres du groupe</h2>
        <dl class="info-grid">
          <div><dt>Cotisation</dt><dd>${formatMoney(group.contribution_amount, group.currency)}</dd></div>
          <div><dt>Fréquence</dt><dd>${label(FREQUENCY_LABELS, group.frequency)}</dd></div>
          <div><dt>Début</dt><dd>${formatDate(group.start_date)}</dd></div>
          <div><dt>Jour d'échéance</dt><dd>${group.frequency === 'monthly' ? `le ${group.due_day} du mois` : 'chaque semaine'}</dd></div>
          <div><dt>Rotation</dt><dd>${label(ROTATION_LABELS, group.rotation_method)}</dd></div>
          <div><dt>Montant versé par cycle</dt><dd>${formatMoney(group.contribution_amount * state.members.filter((m) => m.status === 'active').length, group.currency)}</dd></div>
        </dl>
        ${group.description ? `<p class="muted small mt-4">${escapeHtml(group.description)}</p>` : ''}
      </div>

      ${isAdmin ? `
        <div class="card">
          <h2>Code d'invitation</h2>
          ${invite ? `
            <p class="muted small">Partagez ce code avec vos membres. Les demandes reçues doivent être validées dans l'onglet Membres.</p>
            <span class="code-box">${escapeHtml(invite.invite_code)}</span>
            <div class="share-row">
              <a class="btn btn-whatsapp btn-sm" href="${whatsappLink(invite.invite_code)}" target="_blank" rel="noopener">${icon('message')} Partager sur WhatsApp</a>
              <button class="btn btn-outline btn-sm" id="copy-code" data-code="${escapeHtml(invite.invite_code)}">${icon('copy')} Copier</button>
              ${navigator.share ? `<button class="btn btn-outline btn-sm" id="share-code" data-code="${escapeHtml(invite.invite_code)}">${icon('share')} Autre…</button>` : ''}
            </div>
            <p class="muted small">Utilisé ${invite.uses_count} fois${invite.expires_at ? ` · expire le ${formatDate(invite.expires_at)}` : ''}</p>`
            : '<p class="muted small">Aucun code actif.</p>'}
          <button class="btn btn-ghost btn-sm" id="new-code">${icon('refresh')} Générer un nouveau code</button>
        </div>` : `
        <div class="card">
          <h2>Cycle en cours — statut des membres</h2>
          ${cycleContribs.length ? `<div class="list">${cycleContribs.map((c) => `
            <div class="list-item"><span class="title">${escapeHtml(c.member_name)}</span>${statusBadge(c.effective_status)}</div>`).join('')}</div>`
            : emptyBlock('Aucune contribution pour ce cycle.')}
        </div>`}
    </div>`;
}

function renderMembers() {
  const { members, isAdmin } = state;
  const active = members.filter((m) => m.status === 'active');
  const pending = members.filter((m) => m.status === 'pending');
  const invited = members.filter((m) => m.status === 'invited');
  const former = members.filter((m) => ['left', 'removed'].includes(m.status));

  return `
    ${isAdmin && pending.length ? `
      <div class="card mb-4">
        <h2>Demandes d'adhésion (${pending.length})</h2>
        ${pending.map((m) => memberRow(m, `
          <button class="btn btn-success btn-sm" data-approve="${m.id}">Accepter</button>
          <button class="btn btn-outline btn-sm" data-reject="${m.id}">Refuser</button>`)).join('')}
      </div>` : ''}

    <div class="card">
      <div class="card-header">
        <h2>Membres actifs</h2>
        ${isAdmin ? `<button class="btn btn-primary btn-sm" id="invite-member-2">${icon('plus')} Inviter par email</button>` : ''}
      </div>
      ${active.map((m) => memberRow(m, isAdmin && m.role !== 'admin'
        ? `<button class="btn btn-ghost btn-sm" data-remove="${m.id}" title="Retirer">Retirer</button>` : '')).join('')}
    </div>

    ${isAdmin && invited.length ? `
      <div class="card mt-4"><h2>Invitations envoyées</h2>${invited.map((m) => memberRow(m)).join('')}</div>` : ''}
    ${isAdmin && former.length ? `
      <div class="card mt-4"><h2>Anciens membres</h2>
        <p class="muted small">Conservés pour l'historique (aucune suppression physique).</p>
        ${former.map((m) => memberRow(m)).join('')}</div>` : ''}`;
}

async function renderHistory() {
  const box = $('#history');
  box.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
  try {
    const logs = await getAuditLog(groupId);
    box.innerHTML = `<h2>Journal des opérations</h2>
      <p class="muted small">Ce journal est inaltérable : aucune ligne ne peut être modifiée ou supprimée.</p>
      ${logs.length ? logs.map((l) => `
        <div class="audit-item">
          <span><strong>${label(AUDIT_LABELS, l.action)}</strong>
            <span class="muted"> — ${escapeHtml(l.actor?.full_name || 'Système')}</span>
            ${l.new_data?.rejection_reason ? `<br><span class="muted">Motif : ${escapeHtml(l.new_data.rejection_reason)}</span>` : ''}
            ${l.new_data?.cycle ? `<span class="muted"> · cycle ${l.new_data.cycle}</span>` : ''}</span>
          <span class="muted">${formatDateTime(l.created_at)}</span>
        </div>`).join('') : emptyBlock('Aucune opération enregistrée.')}`;
  } catch (err) {
    box.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

function showTab(name) {
  if (!['overview', 'members', 'history'].includes(name)) name = 'overview';
  $$('#tabs [data-tab]').forEach((t) => {
    if (t.dataset.tab === name) t.setAttribute('aria-current', 'page');
    else t.removeAttribute('aria-current');
  });
  $$('.tab-panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  // L'URL reflète l'onglet : le lien est partageable et le retour arrière fonctionne
  const url = new URL(window.location.href);
  url.searchParams.set('tab', name);
  history.replaceState(null, '', url);
  if (name === 'history') renderHistory();
}

// Après un rechargement (la page est reconstruite), le focus revient sur l'onglet actif
// au lieu d'être perdu.
function focusActiveTab() {
  $('#tabs [aria-current="page"]')?.focus();
}

// Résumé à côté de l'anneau : bénéficiaire actuel, prochain, et votre tour
function renderRingSide() {
  const { schedule } = state;
  const idx = schedule.findIndex((c) => c.cycle_status !== 'closed');
  const current = schedule[idx];
  const nextOne = idx >= 0 ? schedule[idx + 1] : null;
  const mine = schedule.find((c) => c.beneficiary_user_id === ctx.user.id);
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `
    <dl class="info-grid">
      ${row('Reçoit ce tour', current ? `${escapeHtml(current.beneficiary_name || 'À définir')}<br><span class="muted small">${formatDate(current.due_date)}</span>` : 'Rotation terminée')}
      ${row('Tour suivant', nextOne ? `${escapeHtml(nextOne.beneficiary_name || 'À définir')}<br><span class="muted small">${formatDate(nextOne.due_date)}</span>` : '—')}
      ${row('Votre tour', mine ? `Cycle ${mine.cycle_number}<br><span class="muted small">${formatDate(mine.due_date)}</span>` : '<span class="muted">Pas encore attribué</span>')}
      ${row('Montant du pot', current ? formatMoney(current.expected_amount, current.currency) : '—')}
    </dl>`;
}

function whatsappLink(code) {
  const url = new URL('register.html', window.location.href).href;
  const text = `Rejoins notre tontine « ${state.group.name} » sur JEM3I.\nCode d'invitation : ${code}\nCréer un compte : ${url}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function bindEvents() {
  // Onglets internes : changement sans rechargement (les autres sont des liens normaux)
  $('#tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (!tab || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    showTab(tab.dataset.tab);
  });

  $('#edit-group')?.addEventListener('click', openEditModal);
  $('#invite-member')?.addEventListener('click', openInviteModal);
  $('#invite-member-2')?.addEventListener('click', openInviteModal);
  $('#copy-code')?.addEventListener('click', (e) => copyToClipboard(e.currentTarget.dataset.code));
  $('#share-code')?.addEventListener('click', (e) => {
    const code = e.currentTarget.dataset.code;
    navigator.share({
      title: state.group.name,
      text: `Rejoins notre tontine « ${state.group.name} » avec le code ${code}`,
      url: new URL('register.html', window.location.href).href,
    }).catch(() => {});
  });

  $('#new-code')?.addEventListener('click', async () => {
    try {
      const code = await createInvite(groupId);
      toast(`Nouveau code : ${code}`, 'success');
      await load();
    } catch (err) { toast(errorMessage(err), 'error'); }
  });

  $$('[data-approve],[data-reject]').forEach((btn) => btn.addEventListener('click', async () => {
    const accept = Boolean(btn.dataset.approve);
    try {
      await respondMembership(btn.dataset.approve || btn.dataset.reject, accept);
      toast(accept ? 'Membre ajouté au groupe' : 'Demande refusée', 'success');
      await load();
      showTab('members');
      focusActiveTab();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }));

  $$('[data-remove]').forEach((btn) => btn.addEventListener('click', async () => {
    const ok = await confirmModal({
      title: 'Retirer ce membre ?',
      message: 'Son statut passera à « Retiré ». Son historique et ses contributions sont conservés.',
      confirmText: 'Retirer', danger: true,
    });
    if (!ok) return;
    try {
      await removeMember(btn.dataset.remove);
      toast('Membre retiré', 'success');
      await load();
      showTab('members');
      focusActiveTab();
    } catch (err) { toast(errorMessage(err), 'error'); }
  }));
}

function openInviteModal() {
  const { el, close } = openModal(`
    <h2>Inviter un membre</h2>
    <p class="muted small">La personne doit déjà avoir un compte. Elle recevra une notification et devra accepter.</p>
    <form class="form" id="invite-form">
      <div class="field">
        <label for="invite-email">Email du membre</label>
        <input class="input" type="email" id="invite-email" required autocomplete="off" placeholder="membre@exemple.com">
        <span class="error-text"></span>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" data-action="cancel">Annuler</button>
        <button type="submit" class="btn btn-primary">Envoyer l'invitation</button>
      </div>
    </form>`);
  el.querySelector('[data-action="cancel"]').onclick = close;
  el.querySelector('#invite-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = el.querySelector('#invite-email');
    const email = input.value.trim();
    modalFieldError(input, '');
    if (!isEmail(email)) return modalFieldError(input, 'Adresse email invalide.');
    setLoading(e.submitter, true, 'Envoi…');
    try {
      const res = await inviteByEmail(groupId, email);
      toast(`Invitation envoyée à ${res.full_name}`, 'success');
      close();
      await load();
      showTab('members');
      focusActiveTab();
    } catch (err) {
      modalFieldError(input, errorMessage(err));
      setLoading(e.submitter, false);
    }
  });
}

function openEditModal() {
  const { group } = state;
  const { el, close } = openModal(`
    <h2>Modifier le groupe</h2>
    <p class="muted small">Les paramètres financiers (montant, fréquence, membres) sont verrouillés après la création.</p>
    <form class="form" id="edit-form">
      <div class="field"><label for="ed-name">Nom</label>
        <input class="input" id="ed-name" required value="${escapeHtml(group.name)}"><span class="error-text"></span></div>
      <div class="field"><label for="ed-desc">Description</label>
        <textarea class="input" id="ed-desc">${escapeHtml(group.description || '')}</textarea></div>
      <div class="field"><label for="ed-status">Statut</label>
        <select class="input" id="ed-status">
          ${['active', 'paused', 'completed'].map((s) => `<option value="${s}" ${s === group.status ? 'selected' : ''}>${{ active: 'Actif', paused: 'En pause', completed: 'Terminé' }[s]}</option>`).join('')}
        </select></div>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" data-action="cancel">Annuler</button>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
      </div>
    </form>`);
  el.querySelector('[data-action="cancel"]').onclick = close;
  el.querySelector('#edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = el.querySelector('#ed-name').value.trim();
    if (name.length < 2) return modalFieldError(el.querySelector('#ed-name'), 'Le nom est obligatoire.');
    setLoading(e.submitter, true);
    try {
      await updateGroup(groupId, {
        name,
        description: el.querySelector('#ed-desc').value.trim() || null,
        status: el.querySelector('#ed-status').value,
      });
      toast('Groupe mis à jour', 'success');
      close();
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setLoading(e.submitter, false);
    }
  });
}
