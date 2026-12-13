import { escapeHtml } from '../utils/helpers.js';
import { formatMoney, formatDate, initials } from '../utils/formatters.js';

// Anneau de rotation (même langage visuel que la page d'accueil), construit
// à partir du calendrier réel : qui a déjà reçu, qui reçoit ce tour, qui attend.
// schedule = lignes de getSchedule() ; userId = utilisateur connecté.
export function rotationRing(schedule, { userId } = {}) {
  if (!schedule?.length) return '';
  const n = schedule.length;
  const currentIndex = Math.max(0, schedule.findIndex((s) => s.cycle_status !== 'closed'));
  const allClosed = schedule.every((s) => s.cycle_status === 'closed');
  const current = schedule[allClosed ? n - 1 : currentIndex];

  const size = 320;
  const c = size / 2;
  const r = 128;
  // Taille des pastilles adaptée au nombre de membres
  const dot = Math.max(9, Math.min(20, (Math.PI * r) / n - 3));
  const font = Math.max(9, Math.min(13, dot * 0.75));

  const point = (i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2;
    return [c + r * Math.cos(a), c + r * Math.sin(a)];
  };

  const stateOf = (s, i) => {
    if (s.cycle_status === 'closed' || s.payout_status === 'paid') return 'done';
    if (i === currentIndex && !allClosed) return 'now';
    return '';
  };

  // Arc de progression : du premier membre jusqu'au bénéficiaire actuel
  const progressTo = allClosed ? n : currentIndex;
  let arc = '';
  if (progressTo >= n) {
    arc = `<circle class="r-progress" cx="${c}" cy="${c}" r="${r}"/>`;
  } else if (progressTo > 0) {
    const [x0, y0] = point(0);
    const [x1, y1] = point(progressTo);
    const large = progressTo / n > 0.5 ? 1 : 0;
    arc = `<path class="r-progress" d="M${x0} ${y0} A${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}"/>`;
  }

  const dots = schedule.map((s, i) => {
    const [x, y] = point(i);
    const st = stateOf(s, i);
    const me = s.beneficiary_user_id && s.beneficiary_user_id === userId ? ' me' : '';
    const letter = s.beneficiary_name ? initials(s.beneficiary_name).slice(0, n > 16 ? 1 : 2) : '?';
    return `<g class="r-m ${st}${me}"><title>Cycle ${s.cycle_number} : ${escapeHtml(s.beneficiary_name || 'à définir')}</title>
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${dot.toFixed(1)}"/>
      <text x="${x.toFixed(2)}" y="${y.toFixed(2)}" style="font-size:${font.toFixed(1)}px">${escapeHtml(letter)}</text></g>`;
  }).join('');

  const who = current.beneficiary_name
    ? `pour ${escapeHtml(current.beneficiary_name)}${current.beneficiary_user_id === userId ? ' (vous)' : ''}, le ${formatDate(current.due_date)}`
    : 'bénéficiaire à définir';

  const summary = allClosed
    ? 'Rotation terminée : tous les membres ont reçu le pot.'
    : `Tour ${currentIndex + 1} sur ${n}. ${current.beneficiary_name ? `${current.beneficiary_name} reçoit ${formatMoney(current.expected_amount, current.currency)} le ${formatDate(current.due_date)}.` : 'Bénéficiaire à définir.'}`;

  return `
    <figure class="app-ring" role="img" aria-label="${escapeHtml(summary)}">
      <svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
        <circle class="r-track" cx="${c}" cy="${c}" r="${r}"/>
        ${arc}
        ${dots}
      </svg>
      <div class="r-center" aria-hidden="true">
        <span class="r-turn">${allClosed ? 'Rotation terminée' : `Tour ${currentIndex + 1} sur ${n}`}</span>
        <strong class="r-amount">${formatMoney(current.expected_amount, current.currency)}</strong>
        <span class="r-who">${who}</span>
      </div>
    </figure>`;
}

export function ringLegend() {
  return `
    <div class="ring-legend-app" aria-hidden="true">
      <span><i class="done"></i>A déjà reçu</span>
      <span><i class="now"></i>Reçoit ce tour</span>
      <span><i></i>À venir</span>
    </div>`;
}
