import { $, escapeHtml } from '../utils/helpers.js';
import { relativeTime } from '../utils/formatters.js';
import { getNotifications, getUnreadCount, markRead, markAllRead } from '../services/notification.service.js';
import { icon } from '../utils/icons.js';

const ICONS = {
  PAYMENT_REMINDER: icon('clock'), PAYMENT_SUBMITTED: icon('file-text'), PAYMENT_CONFIRMED: icon('circle-check'), PAYMENT_REJECTED: icon('circle-x'),
  PAYOUT_UPCOMING: icon('banknote'), DISPUTE_CREATED: icon('triangle-alert'), DISPUTE_UPDATED: icon('message'), GROUP_AT_RISK: icon('shield-alert'), MEMBERSHIP: icon('users'),
};

export async function initNotifications(userId) {
  const panel = $('#notif-panel');
  if (!panel) return;
  await refreshCount();

  const toggles = document.querySelectorAll('[data-action="notifications"]');
  let opener = null;

  // Une seule fonction de fermeture : panneau caché, aria-expanded remis à jour
  // sur tous les boutons, et focus rendu au bouton d'origine si demandé.
  const closePanel = (restoreFocus) => {
    if (panel.hidden) return;
    const focusWasInside = panel.contains(document.activeElement);
    panel.hidden = true;
    toggles.forEach((b) => b.setAttribute('aria-expanded', 'false'));
    if ((restoreFocus || focusWasInside) && opener && document.contains(opener)) opener.focus();
  };

  toggles.forEach((btn) => {
    btn.setAttribute('aria-controls', 'notif-panel');
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      document.body.classList.remove('sidebar-open');
      if (panel.hidden) {
        opener = btn;
        panel.hidden = false;
        toggles.forEach((b) => b.setAttribute('aria-expanded', String(b === btn)));
        await renderPanel(panel, userId);
        // Focus sur la première notification (pas sur « Tout marquer comme lu »)
        (panel.querySelector('.notif-item') || panel.querySelector('button'))?.focus();
      } else {
        closePanel(true);
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!panel.hidden && !panel.contains(e.target)) closePanel(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) closePanel(true);
  });
}

export async function refreshCount() {
  const badges = document.querySelectorAll('[data-notif-count]');
  if (!badges.length) return;
  const count = await getUnreadCount();
  badges.forEach((badge) => {
    badge.textContent = count > 9 ? '9+' : String(count);
    badge.classList.toggle('hidden', count === 0);
  });
  document.querySelectorAll('button[data-action="notifications"]').forEach((btn) => {
    btn.setAttribute('aria-label', count ? `Notifications (${count} non lue${count > 1 ? 's' : ''})` : 'Notifications');
  });
}

async function renderPanel(panel, userId) {
  panel.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
  let items = [];
  try { items = await getNotifications(20); } catch { /* ignore */ }

  panel.innerHTML = `
    <header>
      <span id="notif-title">Notifications</span>
      <button class="btn btn-ghost btn-sm" data-action="read-all">Tout marquer comme lu</button>
    </header>
    ${items.length === 0 ? '<div class="empty">Aucune notification</div>' : items.map((n) => `
      <button type="button" class="notif-item ${n.read_at ? '' : 'unread'}" data-id="${n.id}" data-link="${escapeHtml(n.link || '')}">
        <span class="notif-title">${ICONS[n.type] || icon('bell')} ${escapeHtml(n.title)}${n.read_at ? '' : '<span class="sr-only"> (non lue)</span>'}</span>
        <span class="notif-body">${escapeHtml(n.body)}</span>
        <span class="notif-body">${relativeTime(n.created_at)}</span>
      </button>`).join('')}`;

  panel.querySelector('[data-action="read-all"]').addEventListener('click', async (e) => {
    e.stopPropagation();
    await markAllRead(userId);
    await refreshCount();
    await renderPanel(panel, userId);
    panel.querySelector('[data-action="read-all"]')?.focus(); // le bouton cliqué a été recréé
  });

  panel.querySelectorAll('.notif-item').forEach((item) => {
    item.addEventListener('click', async () => {
      await markRead(item.dataset.id).catch(() => {});
      if (item.dataset.link) window.location.href = item.dataset.link;
      else {
        const index = [...panel.querySelectorAll('.notif-item')].indexOf(item);
        await refreshCount();
        await renderPanel(panel, userId);
        // Le focus reste sur la même position dans la liste reconstruite
        panel.querySelectorAll('.notif-item')[index]?.focus();
      }
    });
  });
}
