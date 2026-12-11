(function (root) {
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escBr(value) {
    return esc(value).replace(/\n/g, "<br>");
  }

  function src(id, versions) {
    var version = versions && versions[id];
    return "images/photos/" + id + ".jpg" + (version ? "?v=" + version : "");
  }

  function photo(id, versions, alt, lazy) {
    return "<img src=\"" + esc(src(id, versions)) + "\" alt=\"" + esc(alt || "") + "\"" + (lazy ? " loading=\"lazy\"" : "") + ">";
  }

  function flow(site, versions) {
    var tabs = site.events.map(function (event, index) {
      return "<button class=\"flow__tab\" type=\"button\" role=\"tab\" id=\"tab-" + event.id + "\" aria-controls=\"panel-" + event.id + "\" aria-selected=\"" + (index === 0 ? "true" : "false") + "\">" + esc(event.name) + "</button>";
    }).join("\n        ");
    var panels = site.events.map(function (event, index) {
      var cells = event.photos.map(function (item) {
        return "<div class=\"flow__cell\">" + photo(item.id, versions, "", true) + "</div>";
      }).join("");
      var tags = (event.tags || []).map(function (tag) {
        return "<span class=\"flow__tag\">" + esc(tag) + "</span>";
      }).join("");
      return "<div class=\"flow__panel\" id=\"panel-" + event.id + "\" role=\"tabpanel\" aria-labelledby=\"tab-" + event.id + "\"" + (index === 0 ? "" : " hidden") + ">\n" +
        "            <div class=\"flow__copy\">\n" +
        "              <h2 class=\"flow__title\">" + esc(event.title) + "</h2>\n" +
        "              <p class=\"flow__accent\">" + esc(event.accent) + "</p>\n" +
        "              <p class=\"flow__lead\">" + escBr(event.lead) + "</p>\n" +
        "              <button class=\"btn btn--primary\" type=\"button\" data-open-form>" + esc(event.button) + "</button>\n" +
        "            </div>\n" +
        "            <div class=\"flow__media\">\n" +
        "              <div class=\"flow__gallery flow__gallery--" + esc(event.layout || "plain") + "\" role=\"img\" aria-label=\"" + esc(event.galleryLabel || ("Фото: " + event.name)) + "\">" + cells + "</div>\n" +
        "              <div class=\"flow__tags\">" + tags + "</div>\n" +
        "            </div>\n" +
        "          </div>";
    }).join("\n          ");
    return "      <div class=\"flow__tabs\" role=\"tablist\" aria-label=\"Формат мероприятия\">\n        " + tabs + "\n      </div>\n      <div class=\"flow__card\">\n          " + panels + "\n      </div>";
  }

  function timing(site, versions) {
    var block = site.timing;
    var tabs = site.events.map(function (event, index) {
      return "<button class=\"timing__format\" type=\"button\" role=\"tab\" id=\"time-" + event.id + "\" aria-controls=\"track-" + event.id + "\" aria-selected=\"" + (index === 0 ? "true" : "false") + "\"><b>" + esc(event.name) + "</b><span>" + esc(event.timingLabel || event.accent) + "</span></button>";
    }).join("\n            ");
    var tracks = site.events.map(function (event, index) {
      var steps = event.steps.map(function (step) {
        return "<li class=\"timing__step\"><div class=\"timing__photo\" aria-hidden=\"true\">" + photo(step.id, versions, "", true) + "</div><div class=\"timing__mark\"><span class=\"timing__dot\" aria-hidden=\"true\"></span><b class=\"timing__range\">" + esc(step.range) + "</b><span class=\"timing__dur\">" + esc(step.duration) + "</span></div><h3>" + esc(step.name) + "</h3><p>" + escBr(step.text) + "</p></li>";
      }).join("\n              ");
      return "<ol class=\"timing__track\" id=\"track-" + event.id + "\" role=\"tabpanel\" aria-labelledby=\"time-" + event.id + "\"" + (index === 0 ? "" : " hidden") + ">\n              " + steps + "\n            </ol>";
    }).join("\n            ");
    return "        <h2 class=\"timing__title\">" + esc(block.title) + "</h2>\n" +
      "        <p class=\"timing__lead\">" + escBr(block.lead) + "</p>\n" +
      "        <div class=\"timing__layout\">\n" +
      "          <div class=\"timing__formats\" role=\"tablist\" aria-label=\"Формат тайминга\">\n            " + tabs + "\n          </div>\n" +
      "          <div>\n            " + tracks + "\n" +
      "            <p class=\"timing__note\">" + esc(block.note) + "</p>\n" +
      "          </div>\n" +
      "        </div>";
  }

  function teaser(site) {
    var staff = site.staff;
    return "        <div>\n" +
      "          <h2 class=\"staff-teaser__title\">" + esc(staff.title) + "</h2>\n" +
      "          <p class=\"staff-teaser__lead\">" + escBr(staff.teaser) + "</p>\n" +
      "        </div>\n" +
      "        <a class=\"btn btn--primary staff-teaser__cta\" href=\"staff.html\">Подробнее</a>";
  }

  function staffPage(site, versions) {
    var staff = site.staff;
    var roles = staff.roles.map(function (role, index) {
      var tasks = role.tasks.map(function (task, taskIndex) {
        var number = String(taskIndex + 1);
        if (number.length < 2) number = "0" + number;
        return "          <li class=\"staff__item\">\n" +
          "            <span class=\"staff__num\">" + number + "</span>\n" +
          "            <h3>" + esc(task.title) + "</h3>\n" +
          "            <p>" + escBr(task.text) + "</p>\n" +
          "          </li>";
      }).join("\n");
      return "      <section class=\"staff__role\" aria-labelledby=\"" + role.id + "\">\n" +
        "        <div class=\"staff__role-media\">\n" +
        "          <h2 class=\"staff__label\" id=\"" + role.id + "\">" + esc(role.name) + "</h2>\n" +
        "          <div class=\"staff__photo\">" + photo(role.photo, versions, role.alt, index > 0) + "</div>\n" +
        "        </div>\n" +
        "        <ol class=\"staff__list\">\n" + tasks + "\n        </ol>\n" +
        "      </section>";
    }).join("\n\n");
    var note = "<p class=\"staff__note\">" + esc(staff.noteBefore) + "<span>" + esc(staff.noteAccent) + "</span>" + esc(staff.noteEnd) + "<br>" + esc(staff.noteBefore2) + "<span>" + esc(staff.noteOnce) + "</span>" + esc(staff.noteMid) + "<span>" + esc(staff.noteLong) + "</span>" + esc(staff.noteEnd2) + "</p>";
    return "    <a class=\"staff__back\" href=\"index.html\">На главную</a>\n" +
      "    <div class=\"staff__card\">\n" +
      "      <h1>" + esc(staff.title) + "</h1>\n" +
      "      <p class=\"staff__lead\">" + escBr(staff.pageLead) + "</p>\n\n" +
      roles + "\n\n" +
      "      <p class=\"staff__extra\">" + escBr(staff.extra) + "</p>\n" +
      "      " + note + "\n" +
      "      <a class=\"btn\" href=\"index.html#request\">" + esc(staff.button) + "</a>\n" +
      "    </div>";
  }

  root.EventContent = {
    flow: flow,
    timing: timing,
    teaser: teaser,
    staff: staffPage
  };
})(window);
