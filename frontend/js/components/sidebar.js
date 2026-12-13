import { loadComponent, $, $$ } from '../utils/helpers.js';
import { signOut } from '../services/auth.service.js';
import { icon } from '../utils/icons.js';

export async function renderSidebar(activePage) {
  const el = await loadComponent('#sidebar', '../components/sidebar.html');
  if (!el) return;

  $$('a[data-page]', el).forEach((link) => {
    const isActive = link.dataset.page === activePage;
    link.classList.toggle('active', isActive);
    if (isActive) link.setAttribute('aria-current', 'page');
  });

  $('[data-action="logout"]', el).addEventListener('click', async () => {
    await signOut();
    window.location.replace('login.html');
  });

  // Ferme le menu mobile après un clic
  el.addEventListener('click', (e) => {
    if (e.target.closest('a')) document.body.classList.remove('sidebar-open');
  });

  renderBottomNav(activePage);
}

// Mobile : les 5 destinations principales toujours accessibles au pouce.
// Les boutons [data-action] sont branchés par navbar.js et notifications.js.
function renderBottomNav(activePage) {
  if (document.querySelector('.bottom-nav')) return;
  const current = (page) => (page === activePage ? ' aria-current="page"' : '');
  const nav = document.createElement('nav');
  nav.className = 'bottom-nav';
  nav.setAttribute('aria-label', 'Navigation rapide');
  nav.innerHTML = `
    <a href="dashboard.html"${current('dashboard')}>${icon('home')}<span>Accueil</span></a>
    <a href="my-groups.html"${current('groups')}>${icon('users')}<span>Groupes</span></a>
    <a href="contributions.html"${current('contributions')}>${icon('wallet')}<span>Contributions</span></a>
    <button type="button" data-action="notifications" aria-label="Notifications">${icon('bell')}<span>Notifications</span><span class="badge-count hidden" data-notif-count>0</span></button>
    <button type="button" data-action="profile">${icon('user')}<span>Profil</span></button>`;
  document.body.appendChild(nav);
}
