/*************************************************
 *  Dark mode, shared by every page.
 *
 *  The site follows the system setting until the visitor picks a theme with
 *  .js-dark-toggle. Every click switches between light and dark; the icon shows
 *  what the click will do (moon: go dark, sun: go light). The choice is stored
 *  in localStorage under "dark_mode": 0 = light, 1 = dark, 2 = follow the system.
 *  Picking the theme the system uses anyway goes back to following it.
 *
 *  Load at the start of <body> so the theme is applied before first paint.
 **************************************************/

(function () {
  var KEY = 'dark_mode';
  var osDark = window.matchMedia('(prefers-color-scheme: dark)');

  function getMode() {
    try {
      var stored = parseInt(localStorage.getItem(KEY), 10);
      return stored === 0 || stored === 1 ? stored : 2;
    } catch (e) {
      return 2;
    }
  }

  function setMode(mode) {
    try { localStorage.setItem(KEY, String(mode)); } catch (e) { /* private mode */ }
  }

  function isDark(mode) {
    return mode === 1 || (mode === 2 && osDark.matches);
  }

  function render(dark, animate) {
    var body = document.body;
    if (body.classList.contains('dark') === dark) return;
    body.classList.toggle('dark', dark);
    if (animate && body.animate) {
      body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 });
    }
  }

  function updateToggles(dark) {
    Array.prototype.forEach.call(document.querySelectorAll('.js-dark-toggle'), function (toggle) {
      var icon = toggle.querySelector('i');
      if (icon) {
        icon.classList.toggle('fa-sun', dark);
        icon.classList.toggle('fa-moon', !dark);
      }
      toggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    });
  }

  // Page and icon always change together.
  function apply(animate) {
    var dark = isDark(getMode());
    render(dark, animate);
    updateToggles(dark);
  }

  apply(false);

  function init() {
    updateToggles(isDark(getMode()));
    Array.prototype.forEach.call(document.querySelectorAll('.js-dark-toggle'), function (toggle) {
      toggle.addEventListener('click', function (event) {
        event.preventDefault();
        var dark = !document.body.classList.contains('dark');
        setMode(dark === osDark.matches ? 2 : Number(dark));
        // Without storage (private mode) the theme still changes on this page.
        render(dark, true);
        updateToggles(dark);
      });
    });
    osDark.addEventListener('change', function () { apply(true); });
    // Changed in another tab, or on another page before coming back to this one.
    window.addEventListener('storage', function (event) {
      if (event.key === KEY) apply(true);
    });
    window.addEventListener('pageshow', function (event) {
      if (event.persisted) apply(false);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
