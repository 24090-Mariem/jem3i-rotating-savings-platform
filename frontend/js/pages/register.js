import { $, applyBranding, setLoading, errorMessage, flash, loadComponent } from '../utils/helpers.js';
import { isEmail, isPhone, passwordIssues, setFieldError, clearErrors } from '../utils/validators.js';
import { redirectIfAuthenticated } from '../utils/guards.js';
import { signUp } from '../services/auth.service.js';

applyBranding();
loadComponent('#footer', '../components/footer.html');
await redirectIfAuthenticated();

const form = $('#register-form');
const alertBox = $('#form-alert');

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

  const values = {
    fullName: $('#fullName').value.trim(),
    email: $('#email').value.trim(),
    phone: $('#phone').value.trim(),
    password: $('#password').value,
  };
  const confirm = $('#confirmPassword').value;

  let valid = true;
  if (values.fullName.length < 2) { setFieldError($('#fullName'), 'Nom obligatoire.'); valid = false; }
  if (!isEmail(values.email)) { setFieldError($('#email'), 'Email invalide.'); valid = false; }
  if (!isPhone(values.phone)) { setFieldError($('#phone'), 'Numéro invalide (8 à 15 chiffres).'); valid = false; }
  const issues = passwordIssues(values.password);
  if (issues.length) { setFieldError($('#password'), `Mot de passe : ${issues.join(', ')}.`); valid = false; }
  if (confirm !== values.password) { setFieldError($('#confirmPassword'), 'Les mots de passe ne correspondent pas.'); valid = false; }
  if (!valid) return;

  const btn = $('#register-btn');
  setLoading(btn, true, 'Création…');
  try {
    const data = await signUp(values);
    if (data.session) {
      flash(`Bienvenue ${values.fullName.split(' ')[0]} ! Créez ou rejoignez votre premier groupe.`);
      window.location.replace('dashboard.html');
    } else {
      // Confirmation d'email activée dans Supabase
      alertBox.className = 'alert alert-success mb-4';
      alertBox.textContent = 'Compte créé ! Confirmez votre email via le lien reçu, puis connectez-vous.';
      form.reset();
      setLoading(btn, false);
    }
  } catch (err) {
    alertBox.className = 'alert alert-danger mb-4';
    alertBox.textContent = errorMessage(err);
    setLoading(btn, false);
  }
});
