import { $, applyBranding, getParam, setLoading, errorMessage, flash, showFlash } from '../utils/helpers.js';
import { isEmail, setFieldError, clearErrors } from '../utils/validators.js';
import { redirectIfAuthenticated } from '../utils/guards.js';
import { signIn } from '../services/auth.service.js';
import { isConfigured } from '../config/supabase.js';

applyBranding();
showFlash();

// Redirection sûre : uniquement une page locale (pas d'URL externe)
function safeRedirect() {
  const target = getParam('redirect');
  return target && /^[a-z-]+\.html(\?.*)?$/.test(target) ? target : 'dashboard.html';
}

const form = $('#login-form');
const alertBox = $('#form-alert');

function showAlert(message, type = 'danger') {
  alertBox.className = `alert alert-${type} mb-4`;
  alertBox.textContent = message;
}

if (!isConfigured) {
  showAlert('Supabase n\'est pas configuré : renseignez frontend/js/config/supabase.js', 'warning');
}

await redirectIfAuthenticated(safeRedirect());

$('#toggle-password').addEventListener('click', (e) => {
  const input = $('#password');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  e.currentTarget.textContent = show ? 'Masquer' : 'Afficher';
});

// Transmet l'email déjà saisi à la page "Mot de passe oublié"
$('#forgot-password').addEventListener('click', (e) => {
  const email = $('#email').value.trim();
  if (email) e.currentTarget.href = `forgot-password.html?email=${encodeURIComponent(email)}`;
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors(form);
  alertBox.classList.add('hidden');

  const email = $('#email').value.trim();
  const password = $('#password').value;
  let valid = true;
  if (!isEmail(email)) { setFieldError($('#email'), 'Email invalide.'); valid = false; }
  if (!password) { setFieldError($('#password'), 'Mot de passe obligatoire.'); valid = false; }
  if (!valid) return;

  const btn = $('#login-btn');
  setLoading(btn, true, 'Connexion…');
  try {
    await signIn(email, password, $('#remember').checked);
    // Affiché sur la page d'arrivée (un toast ici disparaîtrait avec la redirection)
    flash('Connexion réussie');
    window.location.replace(safeRedirect());
  } catch (err) {
    showAlert(errorMessage(err));
    setLoading(btn, false);
  }
});
