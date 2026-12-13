import { initAppShell } from '../app.js';
import { $, $$, setLoading, errorMessage, toast, flash, escapeHtml } from '../utils/helpers.js';
import { isPositiveNumber, setFieldError, clearErrors } from '../utils/validators.js';
import { formatMoney } from '../utils/formatters.js';
import { createGroup } from '../services/group.service.js';
import { icon } from '../utils/icons.js';

const STEPS = ['Informations', 'Cotisation', 'Membres', 'Rotation'];
let step = 0;

const ctx = await initAppShell({ active: 'groups' });
if (ctx) render();

function render() {
  const today = new Date().toISOString().slice(0, 10);

  $('#page').innerHTML = `
    <div class="page-header">
      <div>
        <nav class="breadcrumb" aria-label="Fil d'Ariane">
          <a href="my-groups.html">Mes groupes</a><span class="sep" aria-hidden="true">›</span><span aria-current="page">Nouvelle tontine</span>
        </nav>
        <h1>Créer une tontine</h1>
        <p>Vous deviendrez automatiquement le responsable de ce groupe.</p>
      </div>
    </div>

    <div class="create-layout">
      <form id="create-form" class="card form create-form" novalidate>
        <ol class="steps-indicator" id="steps" aria-label="Étapes de création">
          ${STEPS.map((label) => `<li>${label}</li>`).join('')}
        </ol>

        <section class="form-section wizard-step" data-step="0" aria-labelledby="st0">
          <h2 id="st0">Informations générales</h2>
          <div class="field">
            <label for="name">Nom du groupe *</label>
            <input class="input" id="name" required maxlength="80" placeholder="Femmes de demain" autocomplete="off">
            <span class="error-text" data-error-for="name"></span>
          </div>
          <div class="field">
            <label for="description">Description <span class="muted">(facultatif)</span></label>
            <textarea class="input" id="description" maxlength="500" placeholder="Objectif, règles particulières…"></textarea>
          </div>
        </section>

        <section class="form-section wizard-step" data-step="1" aria-labelledby="st1" hidden>
          <h2 id="st1">Cotisation</h2>
          <div class="form-row">
            <div class="field">
              <label for="amount">Montant versé par chaque membre *</label>
              <input class="input" type="number" inputmode="numeric" id="amount" min="1" step="1" required value="5000">
              <span class="error-text" data-error-for="amount"></span>
            </div>
            <div class="field">
              <label for="currency">Devise</label>
              <select class="input" id="currency">
                <option value="MRU" selected>MRU — Ouguiya</option>
                <option value="XOF">XOF — Franc CFA</option>
                <option value="EUR">EUR — Euro</option>
                <option value="USD">USD — Dollar</option>
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label for="frequency">Fréquence</label>
              <select class="input" id="frequency">
                <option value="monthly" selected>Mensuelle</option>
                <option value="weekly">Hebdomadaire</option>
              </select>
            </div>
            <div class="field">
              <label for="startDate">Date de début *</label>
              <input class="input" type="date" id="startDate" required value="${today}">
              <span class="error-text" data-error-for="startDate"></span>
            </div>
          </div>
          <div class="field" id="due-day-field">
            <label for="dueDay">Jour d'échéance dans le mois (1 à 28)</label>
            <input class="input" type="number" inputmode="numeric" id="dueDay" min="1" max="28" value="10">
            <span class="error-text" data-error-for="dueDay"></span>
          </div>
          <p class="hint-inline hidden" id="weekly-hint">${icon('info')} L'échéance tombe chaque semaine à partir de la date de début.</p>
        </section>

        <section class="form-section wizard-step" data-step="2" aria-labelledby="st2" hidden>
          <h2 id="st2">Membres</h2>
          <div class="field">
            <label for="maxMembers">Nombre de membres (vous compris) *</label>
            <input class="input" type="number" inputmode="numeric" id="maxMembers" min="2" max="100" required value="10">
            <span class="hint">Tontine rotative : 1 cycle par membre, chacun reçoit le pot une fois.</span>
            <span class="error-text" data-error-for="maxMembers"></span>
          </div>
          <p class="muted small">Après la création, vous obtiendrez un <strong>code d'invitation</strong> à partager (WhatsApp, SMS…) et pourrez aussi inviter par email.</p>
        </section>

        <section class="form-section wizard-step" data-step="3" aria-labelledby="st3" hidden>
          <h2 id="st3">Rotation des bénéficiaires</h2>
          <fieldset class="choice-list">
            <legend class="sr-only">Méthode de rotation</legend>
            <label class="choice"><input type="radio" name="rotation" value="manual" checked>
              <span><strong>Ordre manuel</strong><br><span class="muted small">Vous définissez l'ordre de passage.</span></span></label>
            <label class="choice"><input type="radio" name="rotation" value="random">
              <span><strong>Tirage au sort</strong><br><span class="muted small">Ordre aléatoire, conservé dans l'historique.</span></span></label>
            <label class="choice"><input type="radio" name="rotation" value="vote">
              <span><strong>Vote des membres</strong><br><span class="muted small">Les membres votent pour chaque bénéficiaire.</span></span></label>
          </fieldset>
          <span class="hint">L'ordre se définit dans « Rotation » une fois les membres ajoutés.</span>
          <div class="alert alert-warning mt-4">${icon('lock')} <strong>Avant de valider :</strong> le montant, la devise, la fréquence et le nombre de membres
            ne pourront plus être modifiés après la création. Vérifiez le récapitulatif.</div>
        </section>

        <div class="wizard-nav">
          <button type="button" class="btn btn-outline" id="prev-btn">${icon('arrow-left')} Précédent</button>
          <a class="btn btn-ghost" href="my-groups.html" id="cancel-btn">Annuler</a>
          <button type="button" class="btn btn-primary" id="next-btn">Suivant ${icon('arrow-right')}</button>
          <button type="submit" class="btn btn-primary" id="create-btn">${icon('check')} Créer le groupe</button>
        </div>
      </form>

      <aside class="recap" id="summary" aria-live="polite" aria-label="Récapitulatif"></aside>
    </div>`;

  const form = $('#create-form');
  form.addEventListener('input', updateSummary);
  form.addEventListener('change', updateSummary);
  updateSummary();
  showStep(0);

  $('#next-btn').addEventListener('click', () => {
    if (validateStep(step)) showStep(step + 1, true);
  });
  $('#prev-btn').addEventListener('click', () => showStep(step - 1, true));
  // Entrée dans un champ : passe à l'étape suivante au lieu de soumettre
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT' && step < STEPS.length - 1) {
      e.preventDefault();
      $('#next-btn').click();
    }
  });
  // Clic sur une étape déjà franchie
  $('#steps').addEventListener('click', (e) => {
    const li = e.target.closest('li.done');
    if (li) showStep([...li.parentNode.children].indexOf(li), true);
  });

  form.addEventListener('submit', onSubmit);
}

function showStep(n, focus = false) {
  step = Math.max(0, Math.min(STEPS.length - 1, n));
  $$('.wizard-step').forEach((sec) => { sec.hidden = Number(sec.dataset.step) !== step; });
  $$('#steps li').forEach((li, i) => {
    li.className = i < step ? 'done' : i === step ? 'current' : '';
    if (i === step) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  });
  const last = step === STEPS.length - 1;
  $('#prev-btn').classList.toggle('hidden', step === 0);
  $('#cancel-btn').classList.toggle('hidden', step !== 0);
  $('#next-btn').classList.toggle('hidden', last);
  $('#create-btn').classList.toggle('hidden', !last);
  if (focus) $(`.wizard-step[data-step="${step}"] input, .wizard-step[data-step="${step}"] select`)?.focus();
}

function values() {
  return {
    name: $('#name').value.trim(),
    description: $('#description').value.trim(),
    contributionAmount: $('#amount').value,
    currency: $('#currency').value,
    frequency: $('#frequency').value,
    startDate: $('#startDate').value,
    dueDay: $('#dueDay').value || 10,
    maxMembers: $('#maxMembers').value,
    rotationMethod: $('input[name="rotation"]:checked')?.value || 'manual',
  };
}

// Validation par étape : on ne laisse pas passer une étape incomplète
function validateStep(n) {
  const form = $('#create-form');
  clearErrors(form);
  const v = values();
  const errors = [];
  if (n === 0 && v.name.length < 2) errors.push([$('#name'), 'Le nom est obligatoire (2 caractères minimum).']);
  if (n === 1) {
    if (!isPositiveNumber(v.contributionAmount)) errors.push([$('#amount'), 'Montant strictement positif requis.']);
    if (!v.startDate) errors.push([$('#startDate'), 'Date obligatoire.']);
    const dueDay = Number(v.dueDay);
    if (v.frequency === 'monthly' && !(dueDay >= 1 && dueDay <= 28)) errors.push([$('#dueDay'), 'Choisissez un jour entre 1 et 28.']);
  }
  if (n === 2) {
    const max = Number(v.maxMembers);
    if (!(max >= 2 && max <= 100)) errors.push([$('#maxMembers'), 'Entre 2 et 100 membres.']);
  }
  errors.forEach(([input, msg]) => setFieldError(input, msg));
  if (errors.length) errors[0][0].focus();
  return errors.length === 0;
}

// Date estimée de la dernière échéance (affichage seulement, rien n'est envoyé au serveur).
// - hebdomadaire : date de début + 7 jours par cycle ;
// - mensuelle : première échéance = premier « jour J » (1 à 28) à partir de la date de début,
//   puis un mois par cycle. Le jour J ≤ 28 évite tout débordement (31 janvier + 1 mois ≠ 3 mars).
function estimateLastDue(start, cycles, weekly, dueDay) {
  const d = new Date(`${start}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  if (weekly) {
    d.setDate(d.getDate() + 7 * cycles);
    return d;
  }
  const day = Math.min(Math.max(Number(dueDay) || 1, 1), 28);
  const firstMonthOffset = d.getDate() > day ? 1 : 0;
  return new Date(d.getFullYear(), d.getMonth() + firstMonthOffset + cycles, day);
}

function updateSummary() {
  const v = values();
  const amount = Number(v.contributionAmount) || 0;
  const members = Number(v.maxMembers) || 0;
  const weekly = v.frequency === 'weekly';
  const unit = weekly ? 'semaine' : 'mois';
  const end = members > 0 ? estimateLastDue(v.startDate, members - 1, weekly, v.dueDay) : null;
  const endLabel = end ? end.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '—';
  const rotation = { manual: 'Ordre manuel', random: 'Tirage au sort', vote: 'Vote des membres' }[v.rotationMethod];

  $('#due-day-field').classList.toggle('hidden', weekly);
  $('#weekly-hint').classList.toggle('hidden', !weekly);

  $('#summary').innerHTML = `
    <div class="muted small">Chaque bénéficiaire recevra</div>
    <div class="recap-total">${formatMoney(amount * members, v.currency)}</div>
    <dl>
      <dt>Groupe</dt><dd>${v.name ? escapeHtml(v.name) : '—'}</dd>
      <dt>Cotisation</dt><dd>${formatMoney(amount, v.currency)} / ${unit}</dd>
      <dt>Membres</dt><dd>${members || '—'}</dd>
      <dt>Durée</dt><dd>${members ? `${members} ${weekly ? `semaine${members > 1 ? 's' : ''}` : 'mois'}` : '—'}</dd>
      <dt>Dernière échéance <span class="muted">(estimation)</span></dt><dd>${endLabel}</dd>
      <dt>Rotation</dt><dd>${rotation}</dd>
    </dl>
    <p class="hint-inline mt-4">${members} × ${formatMoney(amount, v.currency)} = ${formatMoney(amount * members, v.currency)} versés à chaque cycle.</p>`;
}

async function onSubmit(e) {
  e.preventDefault();
  // Revalide toutes les étapes ; retourne à la première incomplète
  for (let i = 0; i < STEPS.length - 1; i += 1) {
    if (!validateStep(i)) { showStep(i); validateStep(i); return; }
  }
  const btn = $('#create-btn');
  setLoading(btn, true, 'Création…');
  try {
    const group = await createGroup(values());
    flash(`Groupe « ${group.name} » créé ! Partagez le code ${group.invite_code} avec vos membres.`);
    window.location.replace(`group-details.html?id=${group.id}`);
  } catch (err) {
    toast(errorMessage(err), 'error');
    setLoading(btn, false);
  }
}
