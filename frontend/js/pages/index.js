// Page d'accueil : branding, footer et bouton « Accéder à JEM3I »
import { applyBranding, loadComponent } from '../utils/helpers.js';
import { getSession } from '../services/auth.service.js';

const DASHBOARD_URL = 'frontend/pages/dashboard.html';
const LOGIN_URL = 'frontend/pages/login.html';

applyBranding();
loadComponent('#footer', 'frontend/components/footer.html');

// Connecté → tableau de bord ; sinon → connexion.
// Sans JavaScript, le lien mène à la page de connexion (href par défaut).
document.querySelectorAll('[data-access]').forEach((link) => {
  link.addEventListener('click', async (event) => {
    event.preventDefault();
    if (link.getAttribute('aria-busy') === 'true') return;
    link.setAttribute('aria-busy', 'true');
    let target = LOGIN_URL;
    try {
      if (await getSession()) target = DASHBOARD_URL;
    } catch {
      // En cas d'erreur réseau, on renvoie vers la connexion
    }
    window.location.href = target;
  });
});

// Retour arrière (cache du navigateur) : réactiver les liens
window.addEventListener('pageshow', () => {
  document.querySelectorAll('[data-access]').forEach((link) => link.removeAttribute('aria-busy'));
});
