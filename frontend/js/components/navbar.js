import { loadComponent, $, escapeHtml, openModal, toast, errorMessage, setLoading, modalFieldError } from '../utils/helpers.js';
import { initials } from '../utils/formatters.js';
import { isPhone } from '../utils/validators.js';
import { updateMyProfile } from '../services/profile.service.js';

export async function renderNavbar({ user, profile }) {
  const el = await loadComponent('#navbar', '../components/navbar.html');
  if (!el) return;

  const name = profile?.full_name || user.email;
  $('[data-user-name]', el).textContent = name.split(' ')[0];
  $('[data-user-initials]', el).textContent = initials(name);

  // Menu latéral (mobile) : l'état ouvert/fermé est exposé aux lecteurs d'écran.
  // La classe peut être retirée ailleurs (clic sur un lien, notifications) : on suit la classe.
  const menuBtn = $('[data-action="menu"]', el);
  menuBtn.setAttribute('aria-controls', 'sidebar');
  const syncMenu = () => menuBtn.setAttribute('aria-expanded', String(document.body.classList.contains('sidebar-open')));
  syncMenu();
  new MutationObserver(syncMenu).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  menuBtn.addEventListener('click', () => {
    document.body.classList.toggle('sidebar-open');
  });
  // Échap referme le menu latéral et rend le focus au bouton
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !document.body.classList.contains('sidebar-open')) return;
    document.body.classList.remove('sidebar-open');
    if (getComputedStyle(menuBtn).display !== 'none') menuBtn.focus();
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
        <input class="input" id="pf-name" required autocomplete="name" value="${escapeHtml(profile?.full_name || '')}">
        <span class="error-text"></span>
      </div>
      <div class="field">
        <label for="pf-email">Email</label>
        <input class="input" id="pf-email" value="${escapeHtml(user.email)}" disabled>
      </div>
      <div class="field">
        <label for="pf-phone">Téléphone</label>
        <input class="input" id="pf-phone" type="tel" autocomplete="tel" value="${escapeHtml(profile?.phone || '')}" placeholder="+222 20 00 00 00">
        <span class="error-text"></span>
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
    const nameInput = el.querySelector('#pf-name');
    const phoneInput = el.querySelector('#pf-phone');
    const fullName = nameInput.value.trim();
    const phone = phoneInput.value.trim();
    modalFieldError(nameInput, '');
    modalFieldError(phoneInput, '');
    if (fullName.length < 2) return modalFieldError(nameInput, 'Le nom est obligatoire.');
    if (!isPhone(phone)) return modalFieldError(phoneInput, 'Numéro invalide (8 à 15 chiffres).');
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
      if (/duplicate|unique/i.test(err.message)) modalFieldError(phoneInput, 'Ce numéro est déjà utilisé.');
      else toast(errorMessage(err), 'error');
      setLoading(btn, false);
    }
  });
}
