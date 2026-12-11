(function () {
  var phone = "+7 (915) 886-78-35";

  function endpoint() {
    return String(window.EVENT_LEAD_URL || "").trim();
  }

  function value(form, name) {
    var input = form.elements.namedItem(name);
    if (!input) return "";
    return String(input.value || "").trim();
  }

  function showError(node, text) {
    node.textContent = text;
    node.hidden = false;
  }

  function bind(form, options) {
    var body = form.querySelector(options.body);
    var success = form.querySelector(options.success);
    var error = form.querySelector(options.error);
    var button = form.querySelector("button[type='submit']");
    var buttonText = button.textContent;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (form.getAttribute("data-busy") === "1") return;
      error.hidden = true;
      var url = endpoint();
      if (!url) {
        showError(error, "Заявка пока не подключена. Позвоните " + phone + ".");
        return;
      }

      var payload = {
        name: value(form, "name"),
        phone: value(form, "phone"),
        consent: !!(form.elements.namedItem("consent") && form.elements.namedItem("consent").checked),
        source: options.source,
        company: value(form, "zxq_leave_blank")
      };
      if (options.event) payload.event = value(form, "event");
      if (options.messenger) payload.messenger = value(form, "messenger");

      form.setAttribute("data-busy", "1");
      var request = fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        mode: "cors",
        credentials: "omit",
        cache: "no-store"
      });
      button.textContent = "Отправляем…";
      request.then(function (response) {
        if (!response.ok) throw new Error("status");
        body.hidden = true;
        success.hidden = false;
      }).catch(function () {
        form.removeAttribute("data-busy");
        button.textContent = buttonText;
        showError(error, "Не получилось отправить. Позвоните " + phone + ".");
      });
    });
  }

  var hero = document.getElementById("request");
  if (hero) {
    bind(hero, {
      body: ".hero__form-fields",
      success: ".hero__form-success",
      error: ".hero__form-error",
      source: "hero",
      event: true,
      messenger: true
    });
  }

  var bottom = document.getElementById("bottom-request");
  if (bottom) {
    bind(bottom, {
      body: ".invite__body",
      success: ".invite__success",
      error: ".invite__error",
      source: "bottom"
    });
  }
})();
