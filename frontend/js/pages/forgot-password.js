import { $, applyBranding, getParam, setLoading, errorMessage } from '../utils/helpers.js';
import { isEmail, setFieldError, clearErrors } from '../utils/validators.js';
import { sendPasswordReset } from '../services/auth.service.js';

applyBranding();

const form = $('#forgot-form');
const alertBox = $('#form-alert');

function showAlert(message, type = 'danger') {
  alertBox.className = `alert alert-${type} mb-4`;
  alertBox.textContent = message;
}

// Email déjà saisi sur la page de connexion
const prefill = getParam('email');
if (prefill) $('#email').value = prefill;
$('#email').focus();

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearErrors(form);
  alertBox.classList.add('hidden');

  const email = $('#email').value.trim();
  if (!isEmail(email)) {
    setFieldError($('#email'), 'Saisissez une adresse email valide.');
    return;
  }

  const btn = $('#forgot-btn');
  setLoading(btn, true, 'Envoi…');
  try {
    await sendPasswordReset(email);
    showAlert(
      `Si un compte existe pour ${email}, un email avec un lien de réinitialisation vient d'être envoyé. Pensez à vérifier vos spams.`,
      'success'
    );
  } catch (err) {
    showAlert(errorMessage(err));
  } finally {
    setLoading(btn, false);
  }
});
