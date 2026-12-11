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

  document.querySelectorAll('[data-action="notifications"]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      document.body.classList.remove('sidebar-open');
      if (panel.hidden) {
        panel.hidden = false;
        await renderPanel(panel, userId);
      } else {
        panel.hidden = true;
      }
    });
  });

  document.addEventListener('click', (e) => {
    if (!panel.hidden && !panel.contains(e.target)) panel.hidden = true;
  });
}

export async function refreshCount() {
  const badge = $('[data-notif-count]');
  if (!badge) return;
  const count = await getUnreadCount();
  badge.textContent = count > 9 ? '9+' : String(count);
  badge.classList.toggle('hidden', count === 0);
}

async function renderPanel(panel, userId) {
  panel.innerHTML = '<div class="loading"><span class="spinner"></span></div>';
  let items = [];
  try { items = await getNotifications(20); } catch { /* ignore */ }

  panel.innerHTML = `
    <header>
      <span>Notifications</span>
      <button class="btn btn-ghost btn-sm" data-action="read-all">Tout marquer comme lu</button>
    </header>
    ${items.length === 0 ? '<div class="empty">Aucune notification</div>' : items.map((n) => `
      <a class="notif-item ${n.read_at ? '' : 'unread'}" data-id="${n.id}" data-link="${escapeHtml(n.link || '')}">
        <div class="notif-title">${ICONS[n.type] || icon('bell')} ${escapeHtml(n.title)}</div>
        <div class="notif-body">${escapeHtml(n.body)}</div>
        <div class="notif-body">${relativeTime(n.created_at)}</div>
      </a>`).join('')}`;

  panel.querySelector('[data-action="read-all"]').addEventListener('click', async (e) => {
    e.stopPropagation();
    await markAllRead(userId);
    await refreshCount();
    await renderPanel(panel, userId);
  });

  panel.querySelectorAll('.notif-item').forEach((item) => {
    item.addEventListener('click', async () => {
      await markRead(item.dataset.id).catch(() => {});
      if (item.dataset.link) window.location.href = item.dataset.link;
      else { await refreshCount(); await renderPanel(panel, userId); }
    });
  });
}
