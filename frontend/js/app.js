// Initialisation commune des pages connectées : garde, sidebar, header, notifications
import { applyBranding, showFlash } from './utils/helpers.js';
import { requireAuth } from './utils/guards.js';
import { getMyProfile } from './services/profile.service.js';
import { renderSidebar } from './components/sidebar.js';
import { renderNavbar } from './components/navbar.js';
import { initNotifications } from './components/notifications.js';
import { onAuthChange } from './services/auth.service.js';

export async function initAppShell({ active } = {}) {
  applyBranding();
  const session = await requireAuth();
  if (!session) return null;

  const user = session.user;
  let profile = null;
  try { profile = await getMyProfile(user.id); } catch { /* profil créé par trigger */ }
  profile = profile || { id: user.id, full_name: user.user_metadata?.full_name || user.email, phone: null };

  // Ordre important : la navbar branche aussi les boutons de la sidebar
  await renderSidebar(active);
  await renderNavbar({ user, profile });
  initNotifications(user.id);
  showFlash();

  // Menus « ⋯ » : fermeture au clic extérieur et avec Échap
  // Un choix dans le menu le referme aussi (sinon il restait ouvert derrière une fenêtre)
  document.addEventListener('click', (e) => {
    document.querySelectorAll('details.menu[open]').forEach((m) => {
      if (!m.contains(e.target) || e.target.closest('.menu-list a, .menu-list button')) m.open = false;
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('details.menu[open]').forEach((m) => { m.open = false; m.querySelector('summary')?.focus(); });
  });

  // Déconnexion depuis un autre onglet
  onAuthChange((event) => {
    if (event === 'SIGNED_OUT') window.location.replace('login.html');
  });

  return { session, user, profile };
}
