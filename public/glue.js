// Injected into every HTML page the canvas serves. This is the only thing the
// tool needs from an app, and the app does not have to know it exists:
//
//   · reports route + overlay state to the parent, so a frame's label stays honest
//   · hands ⌘/Ctrl-wheel to the parent, so zoom works over a live screen
//
// An app that already does this itself can keep doing it — the canvas only acts
// when the route actually changes, so duplicate messages are no-ops.
(function () {
  'use strict';
  if (window.__canvasGlue) return;
  window.__canvasGlue = true;

  var router = 'path';
  try {
    var src = (document.currentScript && document.currentScript.src) || '';
    router = new URL(src).searchParams.get('router') || 'path';
  } catch (err) {
    /* keep the default */
  }

  function readRoute() {
    if (router === 'query') return new URLSearchParams(location.search).get('r') || '';
    return location.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
  }

  function readState() {
    return new URLSearchParams(location.search).get('state') || '';
  }

  function post(type, payload) {
    try {
      if (window.parent !== window) {
        window.parent.postMessage(Object.assign({ source: 'kestrel-app', type: type }, payload), '*');
      }
    } catch (err) {
      /* parent unavailable */
    }
  }

  var last = null;

  function announce(type) {
    var now = readRoute() + '\u0000' + readState();
    if (now === last) return;
    last = now;
    post(type || 'route', { route: readRoute(), state: readState() });
  }

  ['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    if (typeof original !== 'function') return;
    history[name] = function () {
      var out = original.apply(this, arguments);
      announce();
      return out;
    };
  });

  window.addEventListener('popstate', function () {
    announce();
  });
  window.addEventListener('hashchange', function () {
    announce();
  });

  // A wheel over an iframe never reaches the canvas. Hand the gesture up when
  // the app cannot use it (⌘/Ctrl always zooms; a plain scroll chains to the
  // canvas once the content it is over has nothing left to scroll). Without
  // that chaining, two-finger panning dies the moment the pointer sits on a
  // screen — which, on a canvas full of screens, is most of the canvas.
  function canScroll(el, dy) {
    while (el && el !== document.body && el !== document.documentElement) {
      if (el === document.scrollingElement) {
        if (dy < 0 && el.scrollTop > 0) return true;
        if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
      } else if (el.scrollHeight > el.clientHeight + 1) {
        var s = window.getComputedStyle(el);
        if (/(auto|scroll|overlay)/.test(s.overflowY)) {
          if (dy < 0 && el.scrollTop > 0) return true;
          if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        }
      }
      el = el.parentElement;
    }
    return false;
  }

  document.addEventListener(
    'wheel',
    function (e) {
      var zoom = e.ctrlKey || e.metaKey;
      if (!zoom && canScroll(e.target, e.deltaY)) return;
      e.preventDefault();
      post('wheel', {
        deltaX: e.deltaX,
        deltaY: e.deltaY,
        deltaMode: e.deltaMode,
        x: e.clientX,
        y: e.clientY,
        zoom: zoom,
      });
    },
    { passive: false }
  );

  announce('ready');
})();
