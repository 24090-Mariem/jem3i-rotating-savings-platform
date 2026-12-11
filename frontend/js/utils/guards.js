import { supabase, isConfigured } from '../config/supabase.js';
import { getMyMembership } from '../services/member.service.js';
import { icon } from './icons.js';

function showConfigError() {
  document.body.innerHTML = `
    <div style="max-width:560px;margin:4rem auto;font-family:system-ui;padding:1rem">
      <h1>Configuration Supabase manquante</h1>
      <p>Ouvrez <code>frontend/js/config/supabase.js</code> et renseignez
      <code>SUPABASE_URL</code> et <code>SUPABASE_ANON_KEY</code>
      (Supabase &gt; Project Settings &gt; API).</p>
    </div>`;
}

// Page protégée : renvoie la session ou redirige vers /login
export async function requireAuth() {
  if (!isConfigured) {
    showConfigError();
    return null;
  }
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    const current = window.location.pathname.split('/').pop() + window.location.search;
    window.location.replace(`login.html?redirect=${encodeURIComponent(current)}`);
    return null;
  }
  return session;
}

// Pages Login / Register : un utilisateur déjà connecté va au Dashboard
export async function redirectIfAuthenticated(target = 'dashboard.html') {
  if (!isConfigured) return false;
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    window.location.replace(target);
    return true;
  }
  return false;
}

// Vérifie l'appartenance active au groupe (la RLS protège aussi côté serveur)
export async function requireGroupAccess(groupId, userId) {
  if (!groupId) return { allowed: false, reason: 'Groupe non spécifié.' };
  const membership = await getMyMembership(groupId, userId);
  if (!membership) return { allowed: false, reason: 'Vous n\'êtes pas membre de ce groupe.' };
  if (membership.status === 'active') {
    return { allowed: true, membership, isAdmin: membership.role === 'admin' };
  }
  const reasons = {
    invited: 'Vous avez été invité(e) dans ce groupe. Acceptez l\'invitation depuis « Mes groupes ».',
    pending: 'Votre demande d\'adhésion est en attente de validation par le responsable.',
    left: 'Vous avez quitté ce groupe.',
    removed: 'Vous avez été retiré(e) de ce groupe.',
  };
  return { allowed: false, membership, reason: reasons[membership.status] || 'Accès refusé.' };
}

// Bloc HTML "accès refusé"
export function accessDeniedHtml(reason) {
  return `
    <div class="card empty">
      <span class="empty-icon">${icon('lock')}</span>
      <h2>Accès refusé</h2>
      <p>${reason}</p>
      <a class="btn btn-primary" href="my-groups.html">Retour à mes groupes</a>
    </div>`;
}
