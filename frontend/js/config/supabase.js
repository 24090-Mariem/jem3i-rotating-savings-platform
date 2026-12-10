// =====================================================================
// Connexion Supabase
// 1. Supabase > Project Settings > API (ou "Connect")
// 2. Copier "Project URL" et la clé publique "anon" / "publishable"
// NE JAMAIS mettre la clé "service_role" / "secret" ici.
// =====================================================================
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://nlhhtmwkqaubckloovkh.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_QQ7d78y9X8adkofkJ65CqQ_nFElkJ-9';

// Nom affiché partout dans l'application (changer ici pour renommer le produit)
export const APP_NAME = 'JEM3I';
export const APP_TAGLINE = 'Save Together. Grow Together.';

export const PROOF_BUCKET = 'payment-proofs';
export const DEFAULT_CURRENCY = 'MRU';

// "Se souvenir de moi" : session en localStorage (persistante) ou sessionStorage (onglet)
const REMEMBER_KEY = 'app-remember-me';
export function setRememberMe(remember) {
  localStorage.setItem(REMEMBER_KEY, remember ? 'true' : 'false');
}

const sessionStore = {
  getItem: (key) => localStorage.getItem(key) ?? sessionStorage.getItem(key),
  setItem: (key, value) => {
    const remember = localStorage.getItem(REMEMBER_KEY) !== 'false';
    (remember ? localStorage : sessionStorage).setItem(key, value);
  },
  removeItem: (key) => {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  },
};

export const isConfigured = !SUPABASE_URL.includes('VOTRE_PROJECT_REF');

export const supabase = createClient(
  isConfigured ? SUPABASE_URL : 'https://example.supabase.co',
  isConfigured ? SUPABASE_ANON_KEY : 'public-anon-key',
  {
    auth: {
      storage: sessionStore,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
