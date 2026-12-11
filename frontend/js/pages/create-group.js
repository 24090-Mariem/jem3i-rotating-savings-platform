import { initAppShell } from '../app.js';
import { $, setLoading, errorMessage, toast, flash } from '../utils/helpers.js';
import { isPositiveNumber, setFieldError, clearErrors } from '../utils/validators.js';
import { formatMoney } from '../utils/formatters.js';
import { createGroup } from '../services/group.service.js';
import { icon } from '../utils/icons.js';

const ctx = await initAppShell({ active: 'groups' });
if (ctx) render();

function render() {
  const today = new Date().toISOString().slice(0, 10);

  $('#page').innerHTML = `
    <div class="page-header">
      <div>
        <h1>Créer une tontine</h1>
        <p>Vous deviendrez automatiquement le responsable (Group Admin) de ce groupe.</p>
      </div>
    </div>

    <form id="create-form" class="card form create-form" novalidate>
      <section class="form-section">
        <h3>1. Informations générales</h3>
        <div class="field">
          <label for="name">Nom du groupe *</label>
          <input class="input" id="name" required maxlength="80" placeholder="Femmes de demain">
          <span class="error-text" data-error-for="name"></span>
        </div>
        <div class="field">
          <label for="description">Description</label>
          <textarea class="input" id="description" maxlength="500" placeholder="Objectif, règles particulières…"></textarea>
        </div>
      </section>

      <section class="form-section">
        <h3>2. Paramètres financiers</h3>
        <div class="form-row">
          <div class="field">
            <label for="amount">Montant de la contribution *</label>
            <input class="input" type="number" id="amount" min="1" step="1" required value="5000">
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
          <input class="input" type="number" id="dueDay" min="1" max="28" value="10">
          <span class="hint">Pour une tontine hebdomadaire, l'échéance tombe chaque semaine à partir de la date de début.</span>
          <span class="error-text" data-error-for="dueDay"></span>
        </div>
      </section>

      <section class="form-section">
        <h3>3. Membres</h3>
        <div class="form-row">
          <div class="field">
            <label for="maxMembers">Nombre maximum de membres *</label>
            <input class="input" type="number" id="maxMembers" min="2" max="100" required value="10">
            <span class="hint">Tontine rotative : 1 cycle par membre.</span>
            <span class="error-text" data-error-for="maxMembers"></span>
          </div>
          <div class="field">
            <label for="invitation">Méthode d'invitation</label>
            <select class="input" id="invitation">
              <option value="code">Code d'invitation (partageable par WhatsApp)</option>
              <option value="email">Invitation par email (après création)</option>
            </select>
          </div>
        </div>
      </section>

      <section class="form-section">
        <h3>4. Rotation des bénéficiaires</h3>
        <div class="field">
          <label for="rotation">Méthode de rotation</label>
          <select class="input" id="rotation">
            <option value="manual" selected>Ordre manuel (défini par le responsable)</option>
            <option value="random">Tirage au sort documenté</option>
            <option value="vote">Vote des membres</option>
          </select>
          <span class="hint">Le premier bénéficiaire et l'ordre se définissent dans « Rotation » une fois les membres ajoutés.</span>
        </div>
      </section>

      <div class="alert alert-info" id="summary"></div>

      <div class="row" style="justify-content:flex-end">
        <a class="btn btn-outline" href="my-groups.html">Annuler</a>
        <button type="submit" class="btn btn-primary" id="create-btn">Créer le groupe</button>
      </div>
    </form>`;

  const form = $('#create-form');
  const updateSummary = () => {
    const amount = Number($('#amount').value) || 0;
    const members = Number($('#maxMembers').value) || 0;
    const currency = $('#currency').value;
    const freq = $('#frequency').value === 'weekly' ? 'semaines' : 'mois';
    $('#summary').innerHTML = `${icon('info')} ${members} membres × ${formatMoney(amount, currency)} =
      <strong>${formatMoney(amount * members, currency)}</strong> versés au bénéficiaire à chaque cycle,
      sur ${members} ${freq}.`;
    $('#due-day-field').classList.toggle('hidden', $('#frequency').value === 'weekly');
  };
  form.addEventListener('input', updateSummary);
  updateSummary();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors(form);

    const values = {
      name: $('#name').value.trim(),
      description: $('#description').value.trim(),
      contributionAmount: $('#amount').value,
      currency: $('#currency').value,
      frequency: $('#frequency').value,
      startDate: $('#startDate').value,
      dueDay: $('#dueDay').value || 10,
      maxMembers: $('#maxMembers').value,
      rotationMethod: $('#rotation').value,
    };

    let valid = true;
    if (values.name.length < 2) { setFieldError($('#name'), 'Le nom est obligatoire.'); valid = false; }
    if (!isPositiveNumber(values.contributionAmount)) { setFieldError($('#amount'), 'Montant strictement positif requis.'); valid = false; }
    if (!values.startDate) { setFieldError($('#startDate'), 'Date obligatoire.'); valid = false; }
    const dueDay = Number(values.dueDay);
    if (!(dueDay >= 1 && dueDay <= 28)) { setFieldError($('#dueDay'), 'Entre 1 et 28.'); valid = false; }
    const max = Number(values.maxMembers);
    if (!(max >= 2 && max <= 100)) { setFieldError($('#maxMembers'), 'Entre 2 et 100 membres.'); valid = false; }
    if (!valid) return;

    const btn = $('#create-btn');
    setLoading(btn, true, 'Création…');
    try {
      const group = await createGroup(values);
      flash(`Groupe « ${group.name} » créé ! Partagez le code ${group.invite_code} avec vos membres.`);
      const tab = $('#invitation').value === 'email' ? '&tab=members' : '';
      window.location.replace(`group-details.html?id=${group.id}${tab}`);
    } catch (err) {
      toast(errorMessage(err), 'error');
      setLoading(btn, false);
    }
  });
}
