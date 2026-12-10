import { $, applyBranding, getParam, setLoading, errorMessage, toast, showFlash } from '../utils/helpers.js';
import { isEmail, setFieldError, clearErrors } from '../utils/validators.js';
import { redirectIfAuthenticated } from '../utils/guards.js';
import { signIn, sendPasswordReset } from '../services/auth.service.js';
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

$('#forgot-password').addEventListener('click', async () => {
  const email = $('#email').value.trim();
  if (!isEmail(email)) {
    setFieldError($('#email'), 'Saisissez votre email pour recevoir le lien de réinitialisation.');
    return;
  }
  try {
    await sendPasswordReset(email);
    showAlert('Si un compte existe, un email de réinitialisation a été envoyé.', 'success');
  } catch (err) {
    showAlert(errorMessage(err));
  }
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
    toast('Connexion réussie', 'success');
    window.location.replace(safeRedirect());
  } catch (err) {
    showAlert(errorMessage(err));
    setLoading(btn, false);
  }
});
