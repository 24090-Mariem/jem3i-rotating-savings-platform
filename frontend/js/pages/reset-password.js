import { $, applyBranding, setLoading, errorMessage, flash } from '../utils/helpers.js';
import { passwordIssues, setFieldError, clearErrors } from '../utils/validators.js';
import { getSession, updatePassword, signOut } from '../services/auth.service.js';

applyBranding();

const form = $('#reset-form');
const alertBox = $('#form-alert');

function showAlert(message, type = 'danger') {
  alertBox.className = `alert alert-${type} mb-4`;
  alertBox.textContent = message;
}

// Erreur renvoyée par Supabase dans l'URL (lien expiré ou déjà utilisé)
const hashParams = new URLSearchParams(window.location.hash.slice(1));
const queryParams = new URLSearchParams(window.location.search);
const urlError = hashParams.get('error_description') || queryParams.get('error_description');

// getSession() attend que le client ait lu le jeton de récupération présent dans l'URL
const session = await getSession();
$('#checking').classList.add('hidden');

if (!session) {
  showAlert(
    urlError
      ? 'Ce lien de réinitialisation est invalide ou a expiré. Demandez-en un nouveau depuis la page de connexion.'
      : 'Lien de réinitialisation manquant ou expiré. Demandez-en un nouveau depuis la page de connexion.',
    'warning'
  );
} else {
  form.classList.remove('hidden');
  $('#password').focus();
}

$('#toggle-password').addEventListener('click', (e) => {
  const show = $('#password').type === 'password';
  $('#password').type = show ? 'text' : 'password';
  $('#confirmPassword').type = show ? 'text' : 'password';
  e.currentTarget.textContent = show ? 'Masquer' : 'Afficher';
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors(form);
  alertBox.classList.add('hidden');

  const password = $('#password').value;
  const confirm = $('#confirmPassword').value;
  let valid = true;
  const issues = passwordIssues(password);
  if (issues.length) { setFieldError($('#password'), `Mot de passe : ${issues.join(', ')}.`); valid = false; }
  if (confirm !== password) { setFieldError($('#confirmPassword'), 'Les mots de passe ne correspondent pas.'); valid = false; }
  if (!valid) return;

  const btn = $('#reset-btn');
  setLoading(btn, true, 'Enregistrement…');
  try {
    await updatePassword(password);
    // On ferme la session de récupération : l'utilisateur se reconnecte avec le nouveau mot de passe
    await signOut();
    flash('Mot de passe modifié. Connectez-vous avec votre nouveau mot de passe.', 'success');
    window.location.replace('login.html');
  } catch (err) {
    showAlert(errorMessage(err));
    setLoading(btn, false);
  }
});
