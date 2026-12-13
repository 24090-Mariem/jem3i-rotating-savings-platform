import { initAppShell } from '../app.js';
import {
  $, escapeHtml, getParam, toast, errorMessage, emptyBlock, setLoading, confirmModal, promptModal,
} from '../utils/helpers.js';
import { formatMoney, formatDate, formatDateTime, AUDIT_LABELS, label } from '../utils/formatters.js';
import { requireGroupAccess, accessDeniedHtml } from '../utils/guards.js';
import { getContribution, canReviewContribution } from '../services/contribution.service.js';
import { getEntityHistory } from '../services/group.service.js';
import {
  getProofs, getProofUrl, uploadAndSubmitProof, validateProofFile, confirmContribution, rejectContribution,
} from '../services/payment.service.js';
import { statusBadge } from '../components/status-badge.js';
import { icon } from '../utils/icons.js';

const contributionId = getParam('id');
let state = {};

const ctx = await initAppShell({ active: 'contributions' });
if (ctx) await load();

async function load() {
  const page = $('#page');
  let contribution;
  try {
    contribution = contributionId ? await getContribution(contributionId) : null;
  } catch (err) {
    page.innerHTML = `<div class="alert alert-danger">${escapeHtml(errorMessage(err))}</div>`;
    return;
  }
  // La RLS ne renvoie rien si l'utilisateur n'est pas membre du groupe
  if (!contribution) {
    page.innerHTML = accessDeniedHtml('Contribution introuvable ou non autorisée.');
    return;
  }

  const access = await requireGroupAccess(contribution.group_id, ctx.user.id);
  if (!access.allowed) { page.innerHTML = accessDeniedHtml(access.reason); return; }

  const isOwner = contribution.user_id === ctx.user.id;
  const [proofs, history] = await Promise.all([
    getProofs(contributionId).catch(() => []),
    getEntityHistory(contributionId).catch(() => []),
  ]);
  // Aperçus signés (bucket privé)
  await Promise.all(proofs.map(async (p) => { p.url = await getProofUrl(p.storage_path); }));

  state = { contribution, proofs, history, isOwner, isAdmin: access.isAdmin };
  render();
}

function render() {
  const { contribution: c, proofs, history, isOwner, isAdmin } = state;
  const latest = proofs[0];
  const canUpload = isOwner && c.status !== 'confirmed';
  // Un responsable ne vérifie pas son propre justificatif
  const canReview = isAdmin && canReviewContribution(c, ctx.user.id);

  $('#page').innerHTML = `
    <div class="page-header">
      <div>
        <nav class="breadcrumb" aria-label="Fil d'Ariane">
          <a href="my-groups.html">Mes groupes</a><span class="sep" aria-hidden="true">›</span>
          <a href="group-details.html?id=${c.group_id}">${escapeHtml(c.group_name)}</a><span class="sep" aria-hidden="true">›</span>
          <a href="contributions.html?id=${c.group_id}">Contributions</a><span class="sep" aria-hidden="true">›</span>
          <span aria-current="page">Cycle ${c.cycle_number}</span>
        </nav>
        <h1>Contribution — cycle ${c.cycle_number}</h1>
        <p>${escapeHtml(c.member_name)}${isOwner ? ' (vous)' : ''}</p>
      </div>
      <div class="actions">${statusBadge(c.effective_status)}</div>
    </div>

    ${c.status === 'rejected' || (c.rejection_reason && c.status !== 'confirmed') ? `
      <div class="alert alert-danger mb-4">${icon('circle-x')} Justificatif rejeté : ${escapeHtml(c.rejection_reason || '')}
        ${isOwner ? '<br>Vous pouvez soumettre un nouveau justificatif ci-dessous.' : ''}</div>` : ''}
    ${c.status === 'confirmed' ? `
      <div class="alert alert-success mb-4">${icon('circle-check')} Paiement confirmé le ${formatDateTime(c.confirmed_at)}. Cette contribution est verrouillée.</div>` : ''}

    <div class="grid grid-2">
      <div class="stack">
        <div class="card">
          <h2>Informations</h2>
          <dl class="info-grid">
            <div><dt>Membre</dt><dd>${escapeHtml(c.member_name)}</dd></div>
            <div><dt>Montant attendu</dt><dd>${formatMoney(c.expected_amount, c.currency)}</dd></div>
            <div><dt>Cycle</dt><dd>${c.cycle_number}</dd></div>
            <div><dt>Échéance</dt><dd>${formatDate(c.due_date)}</dd></div>
            <div><dt>Statut</dt><dd>${statusBadge(c.effective_status)}</dd></div>
            <div><dt>Soumis le</dt><dd>${c.submitted_at ? formatDateTime(c.submitted_at) : '—'}</dd></div>
          </dl>
        </div>

        ${canReview ? `
          <div class="card">
            <h2>Vérification (responsable)</h2>
            <p class="muted small">Vérifiez que le montant et la référence correspondent avant de confirmer.
              Une confirmation est définitive et journalisée.</p>
            <div class="row">
              <button class="btn btn-success" id="confirm-btn">${icon('check')} Confirmer la réception</button>
              <button class="btn btn-danger" id="reject-btn">${icon('x')} Rejeter le justificatif</button>
            </div>
          </div>` : ''}

        ${canUpload ? `
          <div class="card">
            <h2>${c.status === 'submitted' ? 'Remplacer le justificatif (avant examen)' : 'Soumettre un justificatif'}</h2>
            <form class="form" id="proof-form">
              <p class="muted small">Montant à verser : <strong>${formatMoney(c.expected_amount, c.currency)}</strong>. Payez en dehors de l'application, puis envoyez la preuve ici.</p>
              <div class="proof-pick">
                <label class="btn btn-outline" for="proof-camera">${icon('camera')} Prendre une photo du reçu</label>
                <input type="file" id="proof-camera" accept="image/*" capture="environment" class="sr-only">
              </div>
              <label class="drop-zone" id="drop-zone" for="proof-file">
                ${icon('paperclip')}<span id="file-label">Choisissez ou glissez le fichier du reçu</span>
                <span class="hint-inline">JPG, PNG, WEBP ou PDF — 5 Mo maximum</span>
                <input type="file" id="proof-file" accept="image/png,image/jpeg,image/webp,application/pdf" class="sr-only">
              </label>
              <div class="field">
                <label for="proof-note">Note (référence de transaction, moyen de paiement…)</label>
                <input class="input" id="proof-note" maxlength="200" placeholder="Bankily / Masrvi / Sedad — réf. 123456">
              </div>
              <button class="btn btn-primary" type="submit" id="submit-proof">Envoyer le justificatif</button>
            </form>
          </div>` : ''}

        <div class="card">
          <div class="card-header"><h2>Un problème ?</h2>
            <a class="btn btn-outline btn-sm" href="disputes.html?id=${c.group_id}&contribution=${c.id}">Signaler un litige</a></div>
          <p class="muted small">Un litige n'efface jamais une opération : il est suivi par le responsable du groupe.</p>
        </div>
      </div>

      <div class="stack">
        <div class="card">
          <h2>Justificatif</h2>
          ${latest ? proofPreview(latest) : emptyBlock(isOwner || isAdmin ? 'Aucun justificatif soumis.' : 'Les justificatifs ne sont visibles que par le membre et le responsable.', icon('receipt'))}
        </div>

        ${proofs.length > 1 ? `
          <div class="card"><h2>Justificatifs précédents</h2>
            <div class="list">${proofs.slice(1).map((p) => `
              <div class="list-item">
                <div><div class="title">${formatDateTime(p.created_at)}</div>
                  <div class="meta">${escapeHtml(p.review_note || '')}</div></div>
                <div class="row">${statusBadge(p.status)}${p.url ? `<a class="btn btn-ghost btn-sm" href="${p.url}" target="_blank" rel="noopener">Ouvrir</a>` : ''}</div>
              </div>`).join('')}</div></div>` : ''}

        <div class="card">
          <h2>Historique de vérification</h2>
          ${history.length ? `<ul class="timeline">${history.map((h) => `
            <li><strong>${label(AUDIT_LABELS, h.action)}</strong><br>
              <span class="muted">${escapeHtml(h.actor?.full_name || 'Système')} · ${formatDateTime(h.created_at)}</span>
              ${h.new_data?.rejection_reason ? `<br><span class="muted">Motif : ${escapeHtml(h.new_data.rejection_reason)}</span>` : ''}
            </li>`).join('')}</ul>` : emptyBlock('Aucune opération pour le moment.')}
        </div>
      </div>
    </div>`;

  bindEvents();
}

function proofPreview(p) {
  const isPdf = /\.pdf$/i.test(p.storage_path);
  const media = !p.url
    ? '<div class="proof-placeholder">Aperçu indisponible (fichier de démonstration ou supprimé).</div>'
    : isPdf
      ? `<div class="proof-placeholder">${icon('file-text')} Document PDF<br><a class="btn btn-outline btn-sm mt-4" href="${p.url}" target="_blank" rel="noopener">Ouvrir le PDF</a></div>`
      : `<a href="${p.url}" target="_blank" rel="noopener"><img src="${p.url}" alt="Justificatif de paiement"></a>`;
  return `
    <div class="proof-preview">
      ${media}
      <div class="proof-meta">
        <span>Envoyé par ${escapeHtml(p.uploader?.full_name || '—')} · ${formatDateTime(p.created_at)}</span>
        ${statusBadge(p.status)}
      </div>
      ${p.note ? `<div class="proof-meta"><span>${icon('pencil')} ${escapeHtml(p.note)}</span></div>` : ''}
      ${p.reviewer ? `<div class="proof-meta"><span class="muted">Examiné par ${escapeHtml(p.reviewer.full_name)} · ${formatDateTime(p.reviewed_at)}${p.review_note ? ` — ${escapeHtml(p.review_note)}` : ''}</span></div>` : ''}
    </div>`;
}

function bindEvents() {
  const { contribution: c } = state;

  // ---------- Upload ----------
  const form = $('#proof-form');
  if (form) {
    const input = $('#proof-file');
    const camera = $('#proof-camera');
    const zone = $('#drop-zone');
    let selected = null;
    const pick = (file) => {
      if (!file) return;
      selected = file;
      const problem = validateProofFile(file);
      $('#file-label').textContent = problem ? problem : `✓ ${file.name}`;
      zone.classList.toggle('has-file', !problem);
      zone.classList.toggle('has-error', Boolean(problem));
    };
    const showFile = () => pick(input.files[0]);
    input.addEventListener('change', showFile);
    camera.addEventListener('change', () => pick(camera.files[0]));
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
      if (e.dataTransfer.files.length) { input.files = e.dataTransfer.files; showFile(); }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const file = selected || input.files[0];
      const problem = validateProofFile(file);
      if (problem) {
        $('#file-label').textContent = problem;
        zone.classList.add('has-error');
        input.focus();
        return;
      }
      const btn = $('#submit-proof');
      setLoading(btn, true, 'Envoi…');
      try {
        await uploadAndSubmitProof(file, {
          contributionId: c.id, groupId: c.group_id, userId: ctx.user.id, note: $('#proof-note').value.trim(),
        });
        toast('Justificatif envoyé ! Le responsable va le vérifier.', 'success');
        await load();
      } catch (err) {
        toast(errorMessage(err), 'error');
        setLoading(btn, false);
      }
    });
  }

  // ---------- Vérification par l'admin ----------
  $('#confirm-btn')?.addEventListener('click', async (e) => {
    const ok = await confirmModal({
      title: 'Confirmer ce paiement ?',
      message: `${c.member_name} — ${formatMoney(c.expected_amount, c.currency)} (cycle ${c.cycle_number}). Cette action est définitive.`,
      confirmText: 'Confirmer la réception',
    });
    if (!ok) return;
    setLoading(e.target, true);
    try {
      const res = await confirmContribution(c.id);
      toast(res.message || 'Paiement confirmé', 'success');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
      setLoading(e.target, false);
    }
  });

  $('#reject-btn')?.addEventListener('click', async () => {
    const reason = await promptModal({
      title: 'Rejeter le justificatif',
      label: 'Motif du rejet (obligatoire, visible par le membre)',
      placeholder: 'Ex. : montant incorrect, reçu illisible…',
      confirmText: 'Rejeter',
      danger: true,
    });
    if (!reason) return;
    try {
      await rejectContribution(c.id, reason);
      toast('Justificatif rejeté', 'success');
      await load();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  });
}
