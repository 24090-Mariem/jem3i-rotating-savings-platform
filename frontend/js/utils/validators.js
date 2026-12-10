export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

// Exigences : 8 caractères minimum, au moins une lettre et un chiffre
export function passwordIssues(value) {
  const issues = [];
  const v = String(value || '');
  if (v.length < 8) issues.push('8 caractères minimum');
  if (!/[A-Za-z]/.test(v)) issues.push('au moins une lettre');
  if (!/\d/.test(v)) issues.push('au moins un chiffre');
  return issues;
}

export function isPhone(value) {
  if (!value) return true; // facultatif
  return /^\+?[0-9 ]{8,15}$/.test(String(value).trim());
}

export function isPositiveNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0;
}

// Affiche / efface une erreur sous un champ (<span class="error-text" data-error-for="id">)
export function setFieldError(input, message) {
  if (!input) return;
  input.classList.toggle('invalid', Boolean(message));
  const holder = document.querySelector(`[data-error-for="${input.id}"]`);
  if (holder) holder.textContent = message || '';
}

export function clearErrors(form) {
  form.querySelectorAll('.invalid').forEach((el) => el.classList.remove('invalid'));
  form.querySelectorAll('[data-error-for]').forEach((el) => { el.textContent = ''; });
}
