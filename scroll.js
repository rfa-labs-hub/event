(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

  function behavior() {
    return reduce.matches ? "auto" : "smooth";
  }

  function viewportHeight() {
    return document.documentElement.clientHeight || window.innerHeight;
  }

  function formStaysInHero(target) {
    var hero = document.getElementById("top");
    return target.id === "request" && hero && hero.offsetHeight <= viewportHeight() + 8;
  }

  function scrollToTarget(target) {
    if (!target) return;
    if (target.id === "top" || formStaysInHero(target)) {
      window.scrollTo({ top: 0, behavior: behavior() });
      return;
    }
    if (target.id === "request") {
      var rect = target.getBoundingClientRect();
      var room = viewportHeight() - rect.height;
      var top = rect.top + window.scrollY - (room > 0 ? room / 2 : 0);
      window.scrollTo({ top: Math.max(0, top), behavior: behavior() });
      return;
    }
    target.scrollIntoView({ behavior: behavior(), block: "start" });
  }

  document.addEventListener("click", function (event) {
    var link = event.target.closest("a[href]");
    if (!link) return;
    var url;
    try {
      url = new URL(link.href, location.href);
    } catch (error) {
      return;
    }
    if (url.origin !== location.origin || url.pathname !== location.pathname || !url.hash) return;
    var target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!target) return;
    event.preventDefault();
    if (location.hash !== url.hash) history.pushState(null, "", url.hash);
    scrollToTarget(target);
  });

  var pending = window.__pendingHash || "";
  if (pending && !reduce.matches) {
    var arrived = document.getElementById(decodeURIComponent(pending.slice(1)));
    if (arrived) {
      var place = function () {
        scrollToTarget(arrived);
        if (location.hash !== pending) {
          history.replaceState(null, "", location.pathname + location.search + pending);
        }
        if (formStaysInHero(arrived)) {
          window.scrollTo({ top: 0, behavior: "instant" });
        }
      };
      requestAnimationFrame(place);
      window.addEventListener("load", place);
    }
  }

  window.eventScrollTo = scrollToTarget;
})();
