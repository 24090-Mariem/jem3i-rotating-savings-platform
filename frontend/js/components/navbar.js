import { loadComponent, $, escapeHtml, openModal, toast, errorMessage, setLoading } from '../utils/helpers.js';
import { initials } from '../utils/formatters.js';
import { isPhone } from '../utils/validators.js';
import { updateMyProfile } from '../services/profile.service.js';

export async function renderNavbar({ user, profile }) {
  const el = await loadComponent('#navbar', '../components/navbar.html');
  if (!el) return;

  const name = profile?.full_name || user.email;
  $('[data-user-name]', el).textContent = name.split(' ')[0];
  $('[data-user-initials]', el).textContent = initials(name);

  $('[data-action="menu"]', el).addEventListener('click', () => {
    document.body.classList.toggle('sidebar-open');
  });

  // Profil : depuis l'avatar ou le menu
  document.querySelectorAll('[data-action="profile"]').forEach((btn) => {
    btn.addEventListener('click', () => openProfileModal({ user, profile }));
  });
}

function openProfileModal({ user, profile }) {
  const { el, close } = openModal(`
    <h2>Mon profil</h2>
    <form class="form" id="profile-form">
      <div class="field">
        <label for="pf-name">Nom complet</label>
        <input class="input" id="pf-name" required value="${escapeHtml(profile?.full_name || '')}">
      </div>
      <div class="field">
        <label>Email</label>
        <input class="input" value="${escapeHtml(user.email)}" disabled>
      </div>
      <div class="field">
        <label for="pf-phone">Téléphone</label>
        <input class="input" id="pf-phone" value="${escapeHtml(profile?.phone || '')}" placeholder="+222 ...">
      </div>
      <p class="hint muted small">Votre rôle (Responsable ou Membre) dépend de chaque groupe.</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" data-action="cancel">Fermer</button>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
      </div>
    </form>`);

  el.querySelector('[data-action="cancel"]').onclick = close;
  el.querySelector('#profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fullName = el.querySelector('#pf-name').value.trim();
    const phone = el.querySelector('#pf-phone').value.trim();
    if (fullName.length < 2) return toast('Le nom est obligatoire.', 'error');
    if (!isPhone(phone)) return toast('Numéro de téléphone invalide.', 'error');
    const btn = e.submitter;
    setLoading(btn, true);
    try {
      const updated = await updateMyProfile(user.id, { full_name: fullName, phone });
      Object.assign(profile, updated);
      document.querySelector('[data-user-name]').textContent = fullName.split(' ')[0];
      document.querySelector('[data-user-initials]').textContent = initials(fullName);
      toast('Profil mis à jour', 'success');
      close();
    } catch (err) {
      toast(/duplicate|unique/i.test(err.message) ? 'Ce numéro est déjà utilisé.' : errorMessage(err), 'error');
      setLoading(btn, false);
    }
  });
}
