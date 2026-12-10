import { loadComponent, $, $$ } from '../utils/helpers.js';
import { signOut } from '../services/auth.service.js';

export async function renderSidebar(activePage) {
  const el = await loadComponent('#sidebar', '../components/sidebar.html');
  if (!el) return;

  $$('a[data-page]', el).forEach((link) => {
    link.classList.toggle('active', link.dataset.page === activePage);
  });

  $('[data-action="logout"]', el).addEventListener('click', async () => {
    await signOut();
    window.location.replace('login.html');
  });

  // Ferme le menu mobile après un clic
  el.addEventListener('click', (e) => {
    if (e.target.closest('a')) document.body.classList.remove('sidebar-open');
  });
}
