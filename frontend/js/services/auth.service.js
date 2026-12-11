import { supabase, setRememberMe } from '../config/supabase.js';
import { unwrap } from '../utils/helpers.js';

// POST /auth/v1/signup  (le profil est créé par le trigger handle_new_user)
export function signUp({ fullName, email, phone, password }) {
  return unwrap(supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { full_name: fullName.trim(), phone: phone?.trim() || null },
      emailRedirectTo: new URL('login.html', window.location.href).href,
    },
  }));
}

// POST /auth/v1/token?grant_type=password
export function signIn(email, password, remember = true) {
  setRememberMe(remember);
  return unwrap(supabase.auth.signInWithPassword({ email: email.trim(), password }));
}

export async function signOut() {
  await supabase.auth.signOut();
}

export async function getSession() {
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function sendPasswordReset(email) {
  return unwrap(supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: new URL('reset-password.html', window.location.href).href,
  }));
}

// PUT /auth/v1/user : nécessite la session ouverte par le lien de récupération
export function updatePassword(password) {
  return unwrap(supabase.auth.updateUser({ password }));
}

export function onAuthChange(callback) {
  return supabase.auth.onAuthStateChange((event, session) => callback(event, session));
}
