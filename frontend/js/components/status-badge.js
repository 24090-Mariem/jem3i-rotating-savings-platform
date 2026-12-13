import { STATUS_LABELS, ROLE_LABELS, label } from '../utils/formatters.js';
import { icon } from '../utils/icons.js';

const VARIANTS = {
  confirmed: 'success', approved: 'success', active: 'success', resolved: 'success', paid: 'success', REGULAR: 'success',
  submitted: 'info', in_review: 'info', invited: 'info', planned: 'info', open: 'info',
  unpaid: 'neutral', upcoming: 'neutral', paused: 'neutral', closed: 'neutral', left: 'neutral', completed: 'primary',
  pending: 'warning', late: 'danger', rejected: 'danger', removed: 'danger', AT_RISK: 'danger',
};

// Une icône par famille de statut : l'information ne repose pas que sur la couleur
const VARIANT_ICONS = {
  success: 'check', info: 'clock', warning: 'clock', danger: 'x', primary: 'circle-check', neutral: '',
};
const STATUS_ICONS = { late: 'triangle-alert', unpaid: '', upcoming: '' };

export function statusBadge(status) {
  const variant = VARIANTS[status] || 'neutral';
  const cls = variant === 'neutral' ? '' : `badge-${variant}`;
  const name = status in STATUS_ICONS ? STATUS_ICONS[status] : VARIANT_ICONS[variant];
  return `<span class="badge ${cls}">${name ? icon(name) : ''}${label(STATUS_LABELS, status)}</span>`;
}

export function roleBadge(role) {
  return `<span class="badge ${role === 'admin' ? 'badge-primary' : ''}">${role === 'admin' ? icon('star') : ''}${label(ROLE_LABELS, role)}</span>`;
}

export function healthBadge(health) {
  if (!health) return '';
  return health === 'AT_RISK'
    ? `<span class="badge badge-danger">${icon('triangle-alert')} À risque</span>`
    : `<span class="badge badge-success">${icon('check')} Régulier</span>`;
}
