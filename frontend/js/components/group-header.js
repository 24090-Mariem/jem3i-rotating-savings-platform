import { escapeHtml } from '../utils/helpers.js';
import { icon } from '../utils/icons.js';
import { getGroupMembers } from '../services/member.service.js';
import { getGroupContributions, countAwaitingReview } from '../services/contribution.service.js';
import { getDisputes } from '../services/dispute.service.js';

// Compteurs affichés dans les onglets, calculés à partir des données déjà chargées.
// « À vérifier » suit la règle unique countAwaitingReview (voir contribution.service.js).
export function computeCounts({ members, contributions, disputes, isAdmin, viewerId }) {
  return {
    members: members ? members.filter((m) => m.status === 'active').length : undefined,
    toReview: isAdmin && contributions ? countAwaitingReview(contributions, viewerId) : 0,
    disputes: disputes ? disputes.filter((d) => ['open', 'in_review'].includes(d.status)).length : 0,
  };
}

// Charge seulement ce qui manque à la page pour afficher les mêmes compteurs partout.
// `have` peut contenir des données ou des promesses déjà lancées par la page :
// tout part en parallèle, sans requête en double.
export async function loadGroupCounts(groupId, { isAdmin, viewerId, have = {} }) {
  const [members, contributions, disputes] = await Promise.all([
    have.members || getGroupMembers(groupId).catch(() => null),
    have.contributions || (isAdmin ? getGroupContributions(groupId).catch(() => null) : null),
    have.disputes || getDisputes(groupId).catch(() => null),
  ]);
  return computeCounts({ members, contributions, disputes, isAdmin, viewerId });
}

// En-tête commun à toutes les pages d'un groupe : fil d'Ariane, nom du groupe,
// méta-informations, actions et barre d'onglets identique partout.
// Les onglets sont des liens : l'onglet actif porte aria-current="page".
//
// active : 'overview' | 'members' | 'contributions' | 'rotation' | 'disputes' | 'history'
export function groupHeader({
  groupId, group, active, section = '', meta = '', actions = '', counts = {},
}) {
  const base = `group-details.html?id=${groupId}`;
  const tabs = [
    { key: 'overview', label: 'Aperçu', href: `${base}&tab=overview`, internal: true },
    { key: 'members', label: 'Membres', href: `${base}&tab=members`, internal: true, count: counts.members },
    { key: 'contributions', label: 'Contributions', href: `contributions.html?id=${groupId}`, count: counts.toReview, alert: true },
    { key: 'rotation', label: 'Rotation', href: `rotation-schedule.html?id=${groupId}` },
    { key: 'disputes', label: 'Litiges', href: `disputes.html?id=${groupId}`, count: counts.disputes, alert: true },
    { key: 'history', label: 'Historique', href: `${base}&tab=history`, internal: true },
  ];

  return `
    <header class="group-header mb-4">
      <nav class="breadcrumb" aria-label="Fil d'Ariane">
        <a href="my-groups.html">Mes groupes</a>
        <span class="sep" aria-hidden="true">›</span>
        ${section
          ? `<a href="${base}">${escapeHtml(group.name)}</a><span class="sep" aria-hidden="true">›</span><span aria-current="page">${escapeHtml(section)}</span>`
          : `<span aria-current="page">${escapeHtml(group.name)}</span>`}
      </nav>
      <div class="group-hero">
        <div>
          <h1>${escapeHtml(group.name)}</h1>
          ${meta ? `<div class="meta">${meta}</div>` : ''}
        </div>
        ${actions ? `<div class="actions row">${actions}</div>` : ''}
      </div>
      <nav class="tabs mt-4" id="tabs" aria-label="Sections du groupe">
        ${tabs.map((t) => `
          <a class="tab" href="${t.href}" ${t.internal ? `data-tab="${t.key}"` : ''} ${t.key === active ? 'aria-current="page"' : ''}>
            ${t.label}${t.count ? `<span class="tab-count${t.alert ? ' is-alert' : ''}">${t.count}</span>` : ''}
          </a>`).join('')}
      </nav>
    </header>`;
}

// Menu « ⋯ » : actions secondaires regroupées derrière un seul bouton.
// Simple liste de liens et de boutons (pas de role="menu" : ce rôle impose une
// navigation aux flèches que ce composant ne propose pas). Tab et Échap suffisent.
// items : [{ label, icon, href? , id?, danger? }]
export function moreMenu(items, label = 'Plus d\'actions') {
  const list = items.filter(Boolean);
  if (!list.length) return '';
  return `
    <details class="menu">
      <summary class="btn btn-outline" aria-label="${escapeHtml(label)}">${icon('more')}<span class="menu-label">Plus</span></summary>
      <div class="menu-list">
        ${list.map((it) => (it.href
          ? `<a href="${it.href}" class="${it.danger ? 'danger' : ''}">${it.icon ? icon(it.icon) : ''}${escapeHtml(it.label)}</a>`
          : `<button type="button" id="${it.id}" class="${it.danger ? 'danger' : ''}">${it.icon ? icon(it.icon) : ''}${escapeHtml(it.label)}</button>`)).join('')}
      </div>
    </details>`;
}
