import { APP_NAME } from '../config/supabase.js';
import { icon as svgIcon } from './icons.js';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

export function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Résultat Supabase -> données ou exception
export async function unwrap(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

// Traduction des erreurs les plus courantes
export function errorMessage(error) {
  const msg = error?.message || String(error || 'Erreur inconnue');
  const map = [
    [/Invalid login credentials/i, 'Email ou mot de passe incorrect.'],
    [/Email not confirmed/i, 'Votre email n\'est pas encore confirmé. Vérifiez votre boîte de réception.'],
    [/User already registered/i, 'Un compte existe déjà avec cet email.'],
    [/Password should be at least/i, 'Le mot de passe est trop court.'],
    [/Failed to fetch|NetworkError|Load failed/i, 'Erreur réseau : vérifiez votre connexion et la configuration Supabase.'],
    [/row-level security|permission denied/i, 'Accès refusé.'],
    [/Email address not authorized/i, 'Envoi d\'email refusé par Supabase : configurez un serveur SMTP personnalisé (Authentication > Emails > SMTP Settings).'],
    [/Error sending .*email/i, 'Supabase n\'a pas pu envoyer l\'email : vérifiez la configuration SMTP.'],
    [/rate limit/i,'Trop de tentatives. Réessayez dans quelques minutes.'],
    [/JWT expired/i, 'Votre session a expiré. Reconnectez-vous.'],
  ];
  for (const [regex, text] of map) {
    if (regex.test(msg)) return text;
  }
  return msg;
}

// ---------- Toasts ----------
export function toast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

// Message à afficher après une redirection
export function flash(message, type = 'success') {
  sessionStorage.setItem('flash', JSON.stringify({ message, type }));
}
export function showFlash() {
  const raw = sessionStorage.getItem('flash');
  if (!raw) return;
  sessionStorage.removeItem('flash');
  try {
    const { message, type } = JSON.parse(raw);
    toast(message, type);
  } catch { /* ignore */ }
}

export function setLoading(button, loading, loadingLabel = 'Patientez…') {
  if (!button) return;
  if (loading) {
    button.dataset.label = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span> ${escapeHtml(loadingLabel)}`;
  } else {
    button.disabled = false;
    if (button.dataset.label) button.innerHTML = button.dataset.label;
  }
}

export function loadingBlock(text = 'Chargement…') {
  return `<div class="loading"><span class="spinner"></span> ${escapeHtml(text)}</div>`;
}

export function emptyBlock(text, icon = svgIcon('inbox')) {
  return `<div class="empty"><span class="empty-icon">${icon}</span>${escapeHtml(text)}</div>`;
}

// Remplace "JEM3I" par APP_NAME dans le titre et les éléments [data-app-name]
export function applyBranding() {
  document.querySelectorAll('[data-app-name]').forEach((el) => { el.textContent = APP_NAME; });
  document.title = document.title.replace('JEM3I', APP_NAME);
}

// Charge un fragment HTML (frontend/components/*.html)
export async function loadComponent(target, url) {
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!el) return null;
  const res = await fetch(url);
  el.innerHTML = await res.text();
  applyBranding();
  return el;
}

// ---------- Modales ----------
export function openModal(innerHtml) {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${innerHtml}</div>`;
  document.body.appendChild(backdrop);
  const close = () => backdrop.remove();
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  document.addEventListener('keydown', function onKey(e) {
    if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onKey); }
  });
  return { el: backdrop.querySelector('.modal'), close };
}

export function confirmModal({ title, message, confirmText = 'Confirmer', danger = false }) {
  return new Promise((resolve) => {
    const { el, close } = openModal(`
      <h2>${escapeHtml(title)}</h2>
      <p class="muted">${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button class="btn btn-outline" data-action="cancel">Annuler</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="ok">${escapeHtml(confirmText)}</button>
      </div>`);
    el.querySelector('[data-action="cancel"]').onclick = () => { close(); resolve(false); };
    el.querySelector('[data-action="ok"]').onclick = () => { close(); resolve(true); };
  });
}

export function promptModal({ title, label, placeholder = '', confirmText = 'Valider', multiline = true, required = true, danger = false }) {
  return new Promise((resolve) => {
    const field = multiline
      ? `<textarea class="input" id="prompt-input" placeholder="${escapeHtml(placeholder)}"></textarea>`
      : `<input class="input" id="prompt-input" placeholder="${escapeHtml(placeholder)}">`;
    const { el, close } = openModal(`
      <h2>${escapeHtml(title)}</h2>
      <div class="field">
        <label for="prompt-input">${escapeHtml(label)}</label>
        ${field}
        <span class="error-text" id="prompt-error"></span>
      </div>
      <div class="modal-actions">
        <button class="btn btn-outline" data-action="cancel">Annuler</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-action="ok">${escapeHtml(confirmText)}</button>
      </div>`);
    const input = el.querySelector('#prompt-input');
    input.focus();
    el.querySelector('[data-action="cancel"]').onclick = () => { close(); resolve(null); };
    el.querySelector('[data-action="ok"]').onclick = () => {
      const value = input.value.trim();
      if (required && value.length < 3) {
        el.querySelector('#prompt-error').textContent = 'Ce champ est obligatoire (3 caractères minimum).';
        return;
      }
      close();
      resolve(value);
    };
  });
}

export async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copié dans le presse-papiers', 'success');
  } catch {
    toast(text);
  }
}
