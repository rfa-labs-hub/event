(function () {
  // Номер счётчика из кабинета Яндекс Метрики. Пока он пустой, скрипт не загружается.
  var METRIKA_ID = String(window.__EVENT_METRIKA_ID || "").replace(/\D/g, "");
  var KEY = "event-cookie-choice";
  var bar = document.getElementById("cookie-notice");
  if (!bar) return;

  function read() {
    try {
      return localStorage.getItem(KEY);
    } catch (error) {
      return null;
    }
  }

  function save(value) {
    try {
      localStorage.setItem(KEY, value);
    } catch (error) {}
  }

  var choice = read();
  if (choice === "accepted") {
    loadMetrika();
    return;
  }
  if (choice === "declined") return;

  bar.hidden = false;

  document.getElementById("cookies-accept").addEventListener("click", function () {
    save("accepted");
    bar.hidden = true;
    loadMetrika();
  });

  document.getElementById("cookies-reject").addEventListener("click", function () {
    save("declined");
    bar.hidden = true;
  });

  function loadMetrika() {
    if (!METRIKA_ID || window.__eventMetrika) return;
    window.__eventMetrika = true;
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments); };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) {
        if (document.scripts[j].src === r) return;
      }
      k = e.createElement(t);
      a = e.getElementsByTagName(t)[0];
      k.async = 1;
      k.src = r;
      a.parentNode.insertBefore(k, a);
    })(window, document, "script", "https://mc.yandex.ru/metrika/tag.js?id=" + METRIKA_ID, "ym");
    window.ym(METRIKA_ID, "init", {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true
    });
  }
})();
