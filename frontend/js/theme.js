// =====================================================================
// Thème clair / sombre
// Chargé en <script> classique dans le <head> de chaque page (avant le CSS
// visible) pour appliquer le thème sans flash.
// - Par défaut : suit le thème de l'appareil (et ses changements en direct).
// - Bouton [data-theme-toggle] : bascule et mémorise le choix.
//   Si le choix redevient celui de l'appareil, on revient au mode automatique.
// =====================================================================
(function () {
  var KEY = 'app-theme';
  var root = document.documentElement;
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function systemTheme() {
    return media && media.matches ? 'dark' : 'light';
  }
  function storedTheme() {
    try {
      var value = localStorage.getItem(KEY);
      return value === 'light' || value === 'dark' ? value : null;
    } catch (e) { return null; }
  }
  function apply() {
    root.setAttribute('data-theme', storedTheme() || systemTheme());
  }

  apply();

  if (media) {
    if (media.addEventListener) media.addEventListener('change', apply);
    else if (media.addListener) media.addListener(apply);
  }
  // Synchronise les autres onglets ouverts
  window.addEventListener('storage', function (e) { if (e.key === KEY) apply(); });

  // Délégation : fonctionne aussi pour les boutons insérés plus tard (navbar chargée en JS)
  document.addEventListener('click', function (e) {
    var button = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!button) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try {
      if (next === systemTheme()) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch (err) { /* stockage indisponible : le changement reste pour cette page */ }
    root.setAttribute('data-theme', next);
  });
})();
