import { STATUS_LABELS, ROLE_LABELS, label } from '../utils/formatters.js';
import { icon } from '../utils/icons.js';

const VARIANTS = {
  confirmed: 'success', approved: 'success', active: 'success', resolved: 'success', paid: 'success', REGULAR: 'success',
  submitted: 'info', in_review: 'info', invited: 'info', planned: 'info', open: 'info',
  unpaid: 'neutral', upcoming: 'neutral', paused: 'neutral', closed: 'neutral', left: 'neutral', completed: 'primary',
  pending: 'warning', late: 'danger', rejected: 'danger', removed: 'danger', AT_RISK: 'danger',
};

export function statusBadge(status) {
  const variant = VARIANTS[status] || 'neutral';
  const cls = variant === 'neutral' ? '' : `badge-${variant}`;
  return `<span class="badge ${cls}">${label(STATUS_LABELS, status)}</span>`;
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
