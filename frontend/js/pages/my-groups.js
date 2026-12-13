import { initAppShell } from '../app.js';
import { $, $$, escapeHtml, toast, errorMessage, emptyBlock, setLoading } from '../utils/helpers.js';
import { getMyGroups } from '../services/group.service.js';
import { joinByCode } from '../services/invitation.service.js';
import { respondMembership } from '../services/member.service.js';
import { groupCard } from '../components/group-card.js';
import { icon } from '../utils/icons.js';
import { setFieldError } from '../utils/validators.js';

const FILTERS = {
  all: { label: 'Tous', test: () => true },
  admin: { label: 'Responsable', test: (g) => g.role === 'admin' },
  member: { label: 'Membre', test: (g) => g.role === 'member' },
  active: { label: 'Actifs', test: (g) => g.member_status === 'active' && g.group_status === 'active' },
  at_risk: { label: 'À risque', test: (g) => g.health === 'AT_RISK' },
  completed: { label: 'Terminés', test: (g) => g.group_status === 'completed' },
  waiting: { label: 'Invitations', test: (g) => g.member_status !== 'active' },
};

let groups = [];
let currentFilter = 'all';

const ctx = await initAppShell({ active: 'groups' });
if (ctx) {
  renderLayout();
  await load();
}

function renderLayout() {
  $('#page').innerHTML = `
    <div class="page-header">
      <div>
        <h1>Mes groupes</h1>
        <p>Toutes les tontines auxquelles vous participez</p>
      </div>
      <div class="actions"><a class="btn btn-primary" href="create-group.html">${icon('plus')} Créer un groupe</a></div>
    </div>

    <form class="card join-card mb-4" id="join-form" novalidate>
      <div class="field">
        <label for="invite-code">Vous avez un code d'invitation ?</label>
        <div class="join-form">
          <input class="input" id="invite-code" maxlength="12" placeholder="Ex. : AB12CD" autocomplete="off" autocapitalize="characters" required aria-describedby="invite-hint">
          <button class="btn btn-primary" type="submit">Rejoindre</button>
        </div>
        <span class="hint" id="invite-hint">Le responsable du groupe vous l'a transmis (WhatsApp, SMS…). Il devra valider votre demande.</span>
        <span class="error-text" data-error-for="invite-code"></span>
      </div>
    </form>
    <div class="groups-toolbar">
      <div class="chips" id="filters" role="group" aria-label="Filtrer les groupes">
        ${Object.entries(FILTERS).map(([key, f]) =>
          `<button type="button" class="chip ${key === 'all' ? 'active' : ''}" data-filter="${key}" aria-pressed="${key === 'all'}">${f.label}</button>`).join('')}
      </div>
    </div>

    <div id="groups-list"><div class="loading"><span class="spinner"></span> Chargement…</div></div>`;

  $('#filters').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-filter]');
    if (!chip) return;
    currentFilter = chip.dataset.filter;
    $$('#filters .chip').forEach((c) => {
      c.classList.toggle('active', c === chip);
      c.setAttribute('aria-pressed', String(c === chip));
    });
    renderList();
  });

  $('#join-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#invite-code');
    const code = input.value.trim();
    setFieldError(input, '');
    if (code.length < 4) { setFieldError(input, 'Saisissez le code complet (4 caractères minimum).'); input.focus(); return; }
    const btn = e.submitter;
    setLoading(btn, true, 'Envoi…');
    try {
      const res = await joinByCode(code);
      toast(`Demande envoyée pour « ${res.group_name} ». Le responsable doit la valider.`, 'success');
      $('#invite-code').value = '';
      await load();
    } catch (err) {
      setFieldError(input, errorMessage(err));
    } finally {
      setLoading(btn, false);
    }
  });
  // Lien « J'ai un code » du tableau de bord
  if (location.hash === '#join') $('#invite-code').focus();
}

async function load() {
  try {
    groups = await getMyGroups();
    renderList();
  } catch (err) {
    $('#groups-list').innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
  }
}

function renderList() {
  const list = $('#groups-list');
  const filtered = groups.filter(FILTERS[currentFilter].test);

  if (!groups.length) {
    list.innerHTML = `<div class="card">${emptyBlock('Aucun groupe pour le moment. Créez votre tontine ou rejoignez-en une avec un code d\'invitation.', icon('users'))}</div>`;
    return;
  }
  if (!filtered.length) {
    list.innerHTML = `<div class="card">${emptyBlock('Aucun groupe ne correspond à ce filtre.', icon('search'))}</div>`;
    return;
  }
  list.innerHTML = `<div class="grid grid-auto">${filtered.map(groupCard).join('')}</div>`;

  list.querySelectorAll('[data-accept],[data-decline]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const accept = Boolean(btn.dataset.accept);
      try {
        await respondMembership(btn.dataset.accept || btn.dataset.decline, accept);
        toast(accept ? 'Bienvenue dans le groupe !' : 'Invitation refusée', 'success');
        await load();
      } catch (err) {
        toast(errorMessage(err), 'error');
      }
    });
  });
}
