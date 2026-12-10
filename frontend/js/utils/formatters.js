import { DEFAULT_CURRENCY } from '../config/supabase.js';

export function formatMoney(amount, currency = DEFAULT_CURRENCY) {
  const value = Number(amount || 0);
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value)} ${currency || DEFAULT_CURRENCY}`;
}

// "2026-12-10" est interprété en date locale (pas en UTC)
export function parseDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(value);
}

export function formatDate(value) {
  const d = parseDate(value);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  const d = parseDate(value);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function relativeTime(value) {
  const d = parseDate(value);
  if (!d) return '';
  const diff = (Date.now() - d.getTime()) / 1000;
  if (diff < 60) return 'à l\'instant';
  if (diff < 3600) return `il y a ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `il y a ${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 7) return `il y a ${Math.floor(diff / 86400)} j`;
  return formatDate(d);
}

export function daysUntil(value) {
  const d = parseDate(value);
  if (!d) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((d - today) / 86400000);
}

export function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || '?';
}

export const STATUS_LABELS = {
  // Contributions
  unpaid: 'Non payé',
  submitted: 'En vérification',
  confirmed: 'Confirmé',
  rejected: 'Rejeté',
  late: 'En retard',
  // Justificatifs
  approved: 'Approuvé',
  // Groupes
  active: 'Actif',
  paused: 'En pause',
  completed: 'Terminé',
  REGULAR: 'Régulier',
  AT_RISK: 'À risque',
  // Membres
  invited: 'Invité',
  pending: 'Demande en attente',
  left: 'Parti',
  removed: 'Retiré',
  // Rotation
  planned: 'Planifié',
  paid: 'Versé',
  upcoming: 'À venir',
  open: 'Ouvert',
  closed: 'Clôturé',
  // Litiges
  in_review: 'En examen',
  resolved: 'Résolu',
};

export const ROLE_LABELS = { admin: 'Responsable', member: 'Membre' };
export const FREQUENCY_LABELS = { monthly: 'Mensuelle', weekly: 'Hebdomadaire' };
export const ROTATION_LABELS = { manual: 'Ordre manuel', vote: 'Vote des membres', random: 'Tirage au sort' };

export const AUDIT_LABELS = {
  group_created: 'Groupe créé',
  member_invited: 'Membre invité',
  membership_requested: 'Demande d\'adhésion',
  member_joined: 'Membre ajouté',
  membership_declined: 'Adhésion refusée',
  member_removed: 'Membre retiré',
  proof_submitted: 'Justificatif soumis',
  contribution_submitted: 'Contribution soumise',
  contribution_confirmed: 'Paiement confirmé',
  contribution_rejected: 'Justificatif rejeté',
  contribution_late: 'Contribution en retard',
  self_confirmation: 'Auto-confirmation de l\'administrateur',
  rotation_order_set: 'Ordre de rotation défini',
  rotation_confirmed: 'Rotation confirmée',
  random_draw: 'Tirage au sort effectué',
  payout_insert: 'Bénéficiaire planifié',
  payout_update: 'Bénéficiaire mis à jour',
  payout_delete: 'Bénéficiaire retiré',
  dispute_created: 'Litige ouvert',
  dispute_in_review: 'Litige en examen',
  dispute_resolved: 'Litige résolu',
  dispute_rejected: 'Litige rejeté',
  dispute_open: 'Litige rouvert',
};

export function label(map, key) {
  return map[key] || key || '—';
}
