(function () {
  var AUTH_FLAG = "event-admin-ok";
  var TOKEN_KEY = "event-admin-token";
  var REPO_KEY = "event-admin-repo";
  var FALLBACK_AUTH = {
    salt: "1b1a46d1f2b14d8f6d2e63a6f4191a59",
    hash: "bb8795c88510bbbf28c00e2805c33a00ba1bc153b865a37ebc751c1697283ab0"
  };

  var auth = FALLBACK_AUTH;
  var site = null;
  var catalog = [];
  var versions = {};
  var backups = {};
  var previews = {};
  var dirty = false;
  var sectionId = "gallery";
  var formatId = "business";
  var formatBySection = { gallery: "business", timing: "business", staff: "hostess" };
  var pendingFile = null;
  var pendingSlot = null;
  var pendingBlob = null;
  var previewUrl = "";
  var booted = false;
  var queued = null;

  var gate = document.getElementById("gate");
  var app = document.getElementById("app");
  var board = document.getElementById("board");
  var formatsBox = document.getElementById("formats");
  var toolbar = document.getElementById("toolbar");
  var editor = document.getElementById("editor");
  var saveNote = document.getElementById("save-note");
  var saveContentButton = document.getElementById("save-content");
  var confirmModal = document.getElementById("confirm");
  var statusLine = document.getElementById("status");
  var fileInput = document.getElementById("file");
  var modal = document.getElementById("modal");
  var modalImg = document.getElementById("modal-img");
  var modalFrame = document.getElementById("modal-frame");
  var modalText = document.getElementById("modal-text");
  var modalError = document.getElementById("modal-error");
  var saveButton = document.getElementById("modal-save");
  var keyModal = document.getElementById("key-modal");
  var keyError = document.getElementById("key-error");
  var loginError = document.getElementById("login-error");

  function storageGet(area, key) {
    try { return area.getItem(key); } catch (error) { return null; }
  }

  function storageSet(area, key, value) {
    try { area.setItem(key, value); } catch (error) { return; }
  }

  function storageRemove(area, key) {
    try { area.removeItem(key); } catch (error) { return; }
  }

  function bytesToBase64(bytes) {
    var binary = "";
    var size = 0x8000;
    for (var index = 0; index < bytes.length; index += size) {
      binary += String.fromCharCode.apply(null, bytes.subarray(index, index + size));
    }
    return btoa(binary);
  }

  function textToBase64(text) {
    return bytesToBase64(new TextEncoder().encode(text));
  }

  function base64ToText(value) {
    var binary = atob(value.replace(/\s/g, ""));
    var bytes = new Uint8Array(binary.length);
    for (var index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return new TextDecoder().decode(bytes);
  }

  function sha256(text) {
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buffer) {
      return Array.from(new Uint8Array(buffer)).map(function (byte) {
        return byte.toString(16).padStart(2, "0");
      }).join("");
    });
  }

  function sameText(left, right) {
    if (left.length !== right.length) return false;
    var diff = 0;
    for (var index = 0; index < left.length; index += 1) diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
    return diff === 0;
  }

  function passwordMatches(password) {
    return sha256(auth.salt + password).then(function (hash) {
      return sameText(hash, auth.hash);
    });
  }

  function randomHex(size) {
    var bytes = new Uint8Array(size);
    crypto.getRandomValues(bytes);
    return Array.from(bytes).map(function (byte) {
      return byte.toString(16).padStart(2, "0");
    }).join("");
  }

  function fail(message, status) {
    var error = new Error(message);
    error.fail = true;
    error.status = status || 0;
    return error;
  }

  function needKey(askRepo) {
    var error = new Error(askRepo ? "Не удалось найти репозиторий этого сайта. Укажите владельца и название." : "Нужен ключ GitHub.");
    error.needKey = true;
    error.askRepo = Boolean(askRepo);
    return error;
  }

  function setStatus(text, bad) {
    statusLine.textContent = text || "";
    statusLine.className = "flash" + (bad ? " flash--bad" : text ? " flash--ok" : "");
  }

  function showLoginError(text) {
    loginError.hidden = !text;
    loginError.textContent = text || "";
  }

  function sectionById(id) {
    return catalog.filter(function (item) { return item.id === id; })[0];
  }

  function slotById(id) {
    var found = null;
    catalog.forEach(function (section) {
      section.formats.forEach(function (format) {
        format.slots.forEach(function (slot) {
          if (slot.id === id) found = slot;
        });
      });
    });
    return found;
  }

  function isFresh(id) {
    var found = false;
    if (!site) return false;
    site.events.forEach(function (event) {
      event.photos.forEach(function (photo) { if (photo.id === id && photo.fresh) found = true; });
      event.steps.forEach(function (step) { if (step.id === id && step.fresh) found = true; });
    });
    site.staff.roles.forEach(function (role) { if (role.photo === id && role.fresh) found = true; });
    return found;
  }

  function photoSrc(id) {
    if (previews[id]) return previews[id];
    if (isFresh(id)) return "../images/photos/placeholder.jpg";
    return "../images/photos/" + id + ".jpg" + (versions[id] ? "?v=" + versions[id] : "");
  }

  function makeSlot(id, label, frame, max) {
    return { id: id, label: label, frame: frame, max: max, src: photoSrc(id), backup: Boolean(backups[id]) };
  }

  function buildCatalog() {
    var events = site && site.events ? site.events : [];
    var roles = site && site.staff && site.staff.roles ? site.staff.roles : [];
    return [
      {
        id: "gallery",
        lead: "Название, текст и фото блока «Как проходят мероприятия». Новое мероприятие появляется и в расписании.",
        link: "../index.html#how",
        linkLabel: "Открыть блок на сайте",
        kind: "mosaic",
        formats: events.map(function (event) {
          return {
            id: event.id,
            title: event.name,
            layout: event.layout || "plain",
            slots: event.photos.map(function (photo) {
              return makeSlot(photo.id, photo.label, photo.frame || "photo", 1100);
            })
          };
        })
      },
      {
        id: "timing",
        lead: "Шаги выбранного мероприятия: время, название и описание. Новый шаг и новое мероприятие добавляются здесь же.",
        link: "../index.html#timing",
        linkLabel: "Открыть блок на сайте",
        kind: "wide",
        formats: events.map(function (event) {
          return {
            id: event.id,
            title: event.name,
            layout: "",
            slots: event.steps.map(function (step) {
              return makeSlot(step.id, step.name + " · " + step.range, "wide", 720);
            })
          };
        })
      },
      {
        id: "staff",
        lead: "Роли, задачи и фото страницы персонала. Текст блока на главной тоже меняется здесь.",
        link: "../staff.html",
        linkLabel: "Открыть страницу персонала",
        kind: "portrait",
        formats: roles.map(function (role) {
          return {
            id: role.id,
            title: role.name,
            layout: "",
            slots: [makeSlot(role.photo, role.name, "tall", 1000)]
          };
        })
      }
    ];
  }

  function loadVersions() {
    return Promise.all(["../index.html", "../staff.html"].map(function (page) {
      return fetch(page, { cache: "no-store" }).then(function (response) {
        return response.ok ? response.text() : "";
      }).catch(function () { return ""; });
    })).then(function (pages) {
      var found = {};
      pages.forEach(function (html) {
        var pattern = /images\/photos\/([a-z0-9-]+)\.jpg(?:\?v=(\d+))?/g;
        var match;
        while ((match = pattern.exec(html))) {
          if (match[2]) found[match[1]] = match[2];
        }
      });
      return found;
    });
  }

  function loadBackups() {
    return fetch("../images/photos/backups.json", { cache: "no-store" }).then(function (response) {
      return response.ok ? response.json() : {};
    }).catch(function () { return {}; });
  }

  function undoButton(id) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "undo";
    button.setAttribute("data-undo", id);
    button.textContent = "Вернуть предыдущее";
    return button;
  }

  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.floor(Math.random() * 36).toString(36);
  }

  function markDirty() {
    dirty = true;
    saveNote.textContent = "Есть несохранённые правки. Нажмите «Поставить на сайт», иначе посетители их не увидят.";
  }

  function bindField(label, value, onInput, multiline) {
    var wrap = document.createElement("label");
    wrap.className = "field";
    var title = document.createElement("span");
    title.textContent = label;
    wrap.appendChild(title);
    var input = document.createElement(multiline ? "textarea" : "input");
    if (!multiline) input.type = "text";
    input.autocomplete = "off";
    input.value = value || "";
    input.addEventListener("input", function () {
      onInput(input.value);
      markDirty();
    });
    wrap.appendChild(input);
    return wrap;
  }

  function toolButton(label, ghost, onClick) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = ghost ? "btn btn--ghost" : "btn";
    button.textContent = label;
    button.addEventListener("click", onClick);
    toolbar.appendChild(button);
  }

  function currentEvent() {
    var found = site.events.filter(function (item) { return item.id === formatId; })[0];
    return found || site.events[0];
  }

  function currentRole() {
    var found = site.staff.roles.filter(function (item) { return item.id === formatId; })[0];
    return found || site.staff.roles[0];
  }

  function mountCell(parent, slot) {
    var cell = document.createElement("div");
    cell.className = "cell";
    var button = document.createElement("button");
    button.type = "button";
    button.className = "shot";
    button.setAttribute("data-slot", slot.id);
    button.setAttribute("aria-label", "Заменить фото: " + slot.label);
    var image = document.createElement("img");
    image.alt = "";
    image.src = slot.src;
    var label = document.createElement("span");
    label.className = "shot__label";
    label.textContent = slot.label;
    var action = document.createElement("span");
    action.className = "shot__action";
    action.textContent = "Заменить";
    button.appendChild(image);
    button.appendChild(label);
    button.appendChild(action);
    cell.appendChild(button);
    if (slot.backup) cell.appendChild(undoButton(slot.id));
    ["dragenter", "dragover"].forEach(function (name) {
      cell.addEventListener(name, function (event) {
        event.preventDefault();
        cell.classList.add("is-over");
      });
    });
    cell.addEventListener("dragleave", function () { cell.classList.remove("is-over"); });
    cell.addEventListener("drop", function (event) {
      event.preventDefault();
      cell.classList.remove("is-over");
      var dropped = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (!dropped) return;
      fileInput.dataset.slot = slot.id;
      openPreview(dropped);
    });
    parent.appendChild(cell);
  }

  function closeConfirm() {
    confirmModal.hidden = true;
    document.body.style.overflow = !keyModal.hidden || !modal.hidden ? "hidden" : "";
  }

  function askConfirm(title, text, onYes) {
    document.getElementById("confirm-title").textContent = title;
    document.getElementById("confirm-text").textContent = text;
    document.getElementById("confirm-yes").onclick = function () {
      closeConfirm();
      onYes();
    };
    confirmModal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function addEvent() {
    var id = uid("e");
    var places = ["Слева сверху", "Справа сверху", "Слева снизу", "Справа снизу"];
    site.events.push({
      id: id,
      name: "Новое мероприятие",
      title: "Новое мероприятие",
      accent: "коротко, о чём этот день",
      timingLabel: "кратко для расписания",
      lead: "Опишите, как проходит этот день.",
      button: "Обсудить формат",
      tags: ["Новый формат"],
      galleryLabel: "Фото нового мероприятия",
      layout: "plain",
      photos: [1, 2, 3, 4].map(function (number) {
        return { id: id + "-" + number, label: places[number - 1], frame: "photo", fresh: true };
      }),
      steps: [1, 2, 3].map(function (number) {
        return {
          id: "t-" + id + "-" + number,
          name: "Шаг " + number,
          range: "00:00–00:00",
          duration: "1 час",
          text: "Что происходит на этом шаге",
          fresh: true
        };
      })
    });
    formatBySection.gallery = id;
    formatBySection.timing = id;
    formatId = id;
    markDirty();
    render();
    setHash("#" + sectionId + "-" + id);
  }

  function addStep() {
    var event = currentEvent();
    event.steps.push({
      id: "t-" + event.id + "-" + uid("s"),
      name: "Новый шаг",
      range: "00:00–00:00",
      duration: "1 час",
      text: "Что происходит на этом шаге",
      fresh: true
    });
    markDirty();
    render();
  }

  function addRole() {
    var id = uid("r");
    site.staff.roles.push({
      id: id,
      name: "Новая роль",
      photo: "staff-" + id,
      alt: "Новая роль на мероприятии",
      fresh: true,
      tasks: [{ title: "Задача", text: "Что делает этот человек." }]
    });
    formatBySection.staff = id;
    formatId = id;
    markDirty();
    render();
    setHash("#staff-" + id);
  }

  function addTask() {
    currentRole().tasks.push({ title: "Задача", text: "Что делает этот человек." });
    markDirty();
    render();
  }

  function askRemoveEvent() {
    if (site.events.length < 2) {
      setStatus("Нужно оставить хотя бы одно мероприятие.", true);
      return;
    }
    var event = currentEvent();
    askConfirm("Удалить мероприятие?", "«" + event.name + "» пропадёт и из мероприятий, и из расписания. На сайте это изменится после «Поставить на сайт».", function () {
      var index = site.events.indexOf(event);
      site.events.splice(index, 1);
      var next = site.events[Math.max(0, index - 1)].id;
      formatBySection.gallery = next;
      formatBySection.timing = next;
      formatId = next;
      markDirty();
      render();
      setHash("#" + sectionId + "-" + next);
    });
  }

  function askRemoveStep(step) {
    var event = currentEvent();
    if (event.steps.length < 2) {
      setStatus("В расписании должен остаться хотя бы один шаг.", true);
      return;
    }
    askConfirm("Удалить шаг?", "Шаг «" + step.name + "» пропадёт из расписания «" + event.name + "».", function () {
      event.steps = event.steps.filter(function (item) { return item !== step; });
      markDirty();
      render();
    });
  }

  function askRemoveRole() {
    if (site.staff.roles.length < 2) {
      setStatus("Нужно оставить хотя бы одну роль.", true);
      return;
    }
    var role = currentRole();
    askConfirm("Удалить роль?", "«" + role.name + "» пропадёт со страницы персонала.", function () {
      var index = site.staff.roles.indexOf(role);
      site.staff.roles.splice(index, 1);
      formatBySection.staff = site.staff.roles[Math.max(0, index - 1)].id;
      formatId = formatBySection.staff;
      markDirty();
      render();
      setHash("#staff-" + formatId);
    });
  }

  function askRemoveTask(task) {
    var role = currentRole();
    if (role.tasks.length < 2) {
      setStatus("У роли должна остаться хотя бы одна задача.", true);
      return;
    }
    askConfirm("Удалить задачу?", "Задача «" + task.title + "» пропадёт у роли «" + role.name + "».", function () {
      role.tasks = role.tasks.filter(function (item) { return item !== task; });
      markDirty();
      render();
    });
  }

  function fillToolbar() {
    toolbar.innerHTML = "";
    toolButton("Поставить на сайт", false, function () { saveContentButton.click(); });
    if (sectionId === "staff") {
      toolButton("Добавить роль", false, addRole);
      toolButton("Удалить эту роль", true, askRemoveRole);
      toolButton("Добавить задачу", true, addTask);
      return;
    }
    toolButton("Добавить мероприятие", false, addEvent);
    toolButton("Удалить это мероприятие", true, askRemoveEvent);
    if (sectionId === "timing") toolButton("Добавить шаг", true, addStep);
  }

  function fillEditor() {
    editor.innerHTML = "";
    if (sectionId === "gallery") fillEventEditor();
    else if (sectionId === "timing") fillTimingEditor();
    else fillStaffEditor();
  }

  function fillEventEditor() {
    var event = currentEvent();
    var grid = document.createElement("div");
    grid.className = "editor__grid";
    grid.appendChild(bindField("Название вкладки", event.name, function (value) {
      event.name = value;
      var tab = formatsBox.querySelector("[aria-selected='true']");
      if (tab) tab.textContent = value || "Без названия";
    }));
    grid.appendChild(bindField("Заголовок", event.title, function (value) { event.title = value; }));
    grid.appendChild(bindField("Подзаголовок", event.accent, function (value) { event.accent = value; }));
    grid.appendChild(bindField("Текст кнопки", event.button, function (value) { event.button = value; }));
    editor.appendChild(grid);
    editor.appendChild(bindField("Текст", event.lead, function (value) { event.lead = value; }, true));
    editor.appendChild(bindField("Метки через запятую", (event.tags || []).join(", "), function (value) {
      event.tags = value.split(",").map(function (tag) { return tag.trim(); });
    }));
    editor.appendChild(bindField("Подпись к коллажу", event.galleryLabel || "", function (value) { event.galleryLabel = value; }));
  }

  function fillTimingEditor() {
    var block = site.timing;
    var page = document.createElement("details");
    page.className = "page-copy";
    page.open = true;
    var summary = document.createElement("summary");
    summary.textContent = "Текст всего блока";
    page.appendChild(summary);
    page.appendChild(bindField("Заголовок", block.title, function (value) { block.title = value; }));
    page.appendChild(bindField("Текст под заголовком", block.lead, function (value) { block.lead = value; }, true));
    page.appendChild(bindField("Примечание внизу", block.note, function (value) { block.note = value; }));
    editor.appendChild(page);
    var event = currentEvent();
    editor.appendChild(bindField("Подпись этой вкладки", event.timingLabel || "", function (value) { event.timingLabel = value; }));
    var list = document.createElement("div");
    list.className = "step-list";
    event.steps.forEach(function (step) {
      var row = document.createElement("div");
      row.className = "step";
      var photo = document.createElement("div");
      photo.className = "step__photo";
      var slot = makeSlot(step.id, step.name + " · " + step.range, "wide", 720);
      mountCell(photo, slot);
      row.appendChild(photo);
      var fields = document.createElement("div");
      var grid = document.createElement("div");
      grid.className = "editor__grid";
      grid.appendChild(bindField("Название шага", step.name, function (value) { step.name = value; }));
      grid.appendChild(bindField("Время", step.range, function (value) { step.range = value; }));
      grid.appendChild(bindField("Длительность", step.duration, function (value) { step.duration = value; }));
      fields.appendChild(grid);
      fields.appendChild(bindField("Описание", step.text, function (value) { step.text = value; }, true));
      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "mini";
      remove.textContent = "Удалить шаг";
      remove.addEventListener("click", function () { askRemoveStep(step); });
      fields.appendChild(remove);
      row.appendChild(fields);
      list.appendChild(row);
    });
    editor.appendChild(list);
  }

  function fillStaffEditor() {
    var staff = site.staff;
    var page = document.createElement("details");
    page.className = "page-copy";
    page.open = true;
    var summary = document.createElement("summary");
    summary.textContent = "Текст страницы и блок на главной";
    page.appendChild(summary);
    page.appendChild(bindField("Заголовок", staff.title, function (value) { staff.title = value; }));
    page.appendChild(bindField("Текст под заголовком", staff.pageLead, function (value) { staff.pageLead = value; }, true));
    page.appendChild(bindField("Текст на главной", staff.teaser, function (value) { staff.teaser = value; }, true));
    page.appendChild(bindField("Строка про других специалистов", staff.extra, function (value) { staff.extra = value; }, true));
    page.appendChild(bindField("Текст кнопки", staff.button, function (value) { staff.button = value; }));
    var note = document.createElement("div");
    note.className = "editor__grid";
    note.appendChild(bindField("Фраза, до красного", staff.noteBefore, function (value) { staff.noteBefore = value; }));
    note.appendChild(bindField("Красные слова", staff.noteAccent, function (value) { staff.noteAccent = value; }));
    note.appendChild(bindField("Конец первой строки", staff.noteEnd, function (value) { staff.noteEnd = value; }));
    note.appendChild(bindField("Вторая строка, до красного", staff.noteBefore2, function (value) { staff.noteBefore2 = value; }));
    note.appendChild(bindField("Первые красные слова", staff.noteOnce, function (value) { staff.noteOnce = value; }));
    note.appendChild(bindField("Между красными словами", staff.noteMid, function (value) { staff.noteMid = value; }));
    note.appendChild(bindField("Вторые красные слова", staff.noteLong, function (value) { staff.noteLong = value; }));
    note.appendChild(bindField("Конец второй строки", staff.noteEnd2, function (value) { staff.noteEnd2 = value; }));
    page.appendChild(note);
    editor.appendChild(page);
    var role = currentRole();
    var grid = document.createElement("div");
    grid.className = "editor__grid";
    grid.appendChild(bindField("Название роли", role.name, function (value) {
      role.name = value;
      var tab = formatsBox.querySelector("[aria-selected='true']");
      if (tab) tab.textContent = value || "Без названия";
    }));
    grid.appendChild(bindField("Что на фото", role.alt, function (value) { role.alt = value; }));
    editor.appendChild(grid);
    role.tasks.forEach(function (task, index) {
      var box = document.createElement("div");
      box.className = "task";
      box.appendChild(bindField("Задача " + (index + 1), task.title, function (value) { task.title = value; }));
      box.appendChild(bindField("Описание", task.text, function (value) { task.text = value; }, true));
      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "mini";
      remove.textContent = "Удалить задачу";
      remove.addEventListener("click", function () { askRemoveTask(task); });
      box.appendChild(remove);
      editor.appendChild(box);
    });
  }

  function render() {
    if (!site) return;
    catalog = buildCatalog();
    var section = sectionById(sectionId);
    if (!section || !section.formats.length) return;
    document.getElementById("section-lead").textContent = section.lead;
    var link = document.getElementById("section-link");
    link.href = section.link;
    link.textContent = section.linkLabel;
    document.querySelectorAll(".sections button").forEach(function (button) {
      button.setAttribute("aria-selected", button.getAttribute("data-section") === sectionId ? "true" : "false");
    });
    formatsBox.hidden = false;
    formatsBox.innerHTML = "";
    formatId = formatBySection[sectionId] || section.formats[0].id;
    if (!section.formats.some(function (format) { return format.id === formatId; })) formatId = section.formats[0].id;
    formatBySection[sectionId] = formatId;
    section.formats.forEach(function (format) {
      var button = document.createElement("button");
      button.type = "button";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", format.id === formatId ? "true" : "false");
      button.textContent = format.title;
      button.addEventListener("click", function () {
        formatId = format.id;
        formatBySection[sectionId] = formatId;
        render();
        setHash("#" + sectionId + "-" + formatId);
      });
      formatsBox.appendChild(button);
    });
    var format = section.formats.filter(function (item) { return item.id === formatId; })[0];
    fillToolbar();
    fillEditor();
    board.hidden = sectionId === "timing";
    board.innerHTML = "";
    if (sectionId === "timing") {
      board.removeAttribute("data-layout");
    } else {
      board.className = sectionId === "staff" ? "cards cards--portrait cards--single" : (section.kind === "mosaic" ? "mosaic" : "cards");
      if (section.kind === "mosaic" && format.layout) board.setAttribute("data-layout", format.layout);
      else board.removeAttribute("data-layout");
      format.slots.forEach(function (slot) { mountCell(board, slot); });
    }
    document.getElementById("forget-key").hidden = !storageGet(sessionStorage, TOKEN_KEY);
  }

  function setHash(hash) {
    try {
      history.replaceState(null, "", location.pathname + location.search + hash);
    } catch (error) {}
  }

  function applyHash() {
    var hash = location.hash.replace(/^#/, "");
    if (hash.indexOf("gallery-") === 0) {
      sectionId = "gallery";
      formatBySection.gallery = hash.slice("gallery-".length);
    } else if (hash.indexOf("timing-") === 0) {
      sectionId = "timing";
      formatBySection.timing = hash.slice("timing-".length);
    } else if (hash.indexOf("staff-") === 0) {
      sectionId = "staff";
      formatBySection.staff = hash.slice("staff-".length);
    } else if (hash === "staff") sectionId = "staff";
    else if (hash === "timing") sectionId = "timing";
    else if (hash === "gallery") sectionId = "gallery";
  }

  function loadContent() {
    return fetch("../content.json", { cache: "no-store" }).then(function (response) {
      if (!response.ok) throw fail("Не удалось открыть тексты сайта.");
      return response.json();
    });
  }

  function bootBoard() {
    if (booted) return Promise.resolve();
    booted = true;
    return Promise.all([loadVersions(), loadBackups(), loadContent()]).then(function (result) {
      versions = result[0] || {};
      backups = result[1] && typeof result[1] === "object" ? result[1] : {};
      site = result[2];
      applyHash();
      render();
    }).catch(function (error) {
      setStatus(error && error.message ? error.message : "Не удалось открыть тексты сайта.", true);
    });
  }

  function showGate() {
    gate.hidden = false;
    app.hidden = true;
  }

  function showApp() {
    gate.hidden = true;
    app.hidden = false;
    bootBoard();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = keyModal.hidden ? "" : "hidden";
    saveButton.disabled = false;
    saveButton.textContent = "Поставить на сайт";
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = "";
    pendingFile = null;
    pendingSlot = null;
    pendingBlob = null;
    fileInput.value = "";
  }

  function fileProblem(file) {
    var name = file.name || "";
    if (/\.heic$/i.test(name)) return "Телефон сохранил фото как HEIC. В галерее выберите «Сделать JPEG» или пришлите JPG.";
    if (file.size > 15 * 1024 * 1024) return "Файл больше 15 МБ. Выберите фото поменьше.";
    var typeOk = /^image\/(jpeg|png|webp)$/.test(file.type || "");
    var nameOk = /\.(jpe?g|png|webp)$/i.test(name);
    if ((file.type && !typeOk) || (!file.type && !nameOk)) return "Нужен файл JPG, PNG или WEBP.";
    return "";
  }

  function openPreview(file) {
    var slot = slotById(fileInput.dataset.slot || "");
    if (!slot) return;
    var problem = fileProblem(file);
    if (problem) {
      setStatus(problem, true);
      return;
    }
    pendingFile = file;
    pendingSlot = slot;
    pendingBlob = null;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(file);
    modalImg.src = previewUrl;
    modalFrame.setAttribute("data-frame", slot.frame);
    modalText.textContent = slot.label;
    modalError.hidden = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    saveButton.disabled = false;
    saveButton.textContent = "Поставить на сайт";
    saveButton.focus();
  }

  function bitmapFrom(file) {
    if (typeof createImageBitmap === "function") {
      return createImageBitmap(file, { imageOrientation: "from-image" }).catch(function () {
        return createImageBitmap(file);
      });
    }
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(fail("Этот файл не получилось открыть. Сохраните фото как JPG или PNG и попробуйте снова."));
      };
      image.src = url;
    });
  }

  function prepareJpeg(file, maxSide) {
    return bitmapFrom(file).then(function (bitmap) {
      var width = bitmap.width;
      var height = bitmap.height;
      if (width < 200 || height < 200) {
        if (bitmap.close) bitmap.close();
        throw fail("Фото слишком маленькое и на сайте будет размытым. Выберите файл побольше.");
      }
      if (width * height > 40000000) {
        if (bitmap.close) bitmap.close();
        throw fail("Фото слишком большое. Выберите файл поменьше.");
      }
      var scale = Math.min(1, maxSide / Math.max(width, height));
      var targetWidth = Math.max(1, Math.round(width * scale));
      var targetHeight = Math.max(1, Math.round(height * scale));
      var canvas = document.createElement("canvas");
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      var context = canvas.getContext("2d");
      context.fillStyle = "#ECECE6";
      context.fillRect(0, 0, targetWidth, targetHeight);
      context.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
      if (bitmap.close) bitmap.close();
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) reject(fail("Не получилось подготовить фото."));
          else resolve(blob);
        }, "image/jpeg", 0.82);
      });
    }).catch(function (error) {
      if (error && error.fail) throw error;
      throw fail("Этот файл не получилось открыть. Сохраните фото как JPG или PNG и попробуйте снова.");
    });
  }

  function knownRepo() {
    var saved = null;
    try { saved = JSON.parse(storageGet(localStorage, REPO_KEY) || "null"); } catch (error) { saved = null; }
    var config = window.EVENT_ADMIN || {};
    var owner = (saved && saved.owner) || config.owner || "";
    var repo = (saved && saved.repo) || config.repo || "";
    var branch = (saved && saved.branch) || config.branch || "";
    if (owner && repo) return { owner: owner, repo: repo, branch: branch };
    var host = location.hostname;
    if (!/\.github\.io$/.test(host)) return null;
    owner = host.slice(0, -".github.io".length);
    var path = location.pathname.replace(/\/admin\/.*$/, "").replace(/^\/+|\/+$/g, "");
    if (!owner) return null;
    if (!path) return { owner: owner, repo: owner + ".github.io", branch: "" };
    return { owner: owner, repo: path.split("/")[0], branch: "" };
  }

  function siteHosts() {
    var host = location.hostname.toLowerCase();
    if (host.indexOf("www.") === 0) return [host, host.slice(4)];
    return [host, "www." + host];
  }

  function discoverRepo(token) {
    return github(token, "/user/repos?per_page=100").then(function (repos) {
      if (!Array.isArray(repos) || !repos.length) return null;
      if (repos.length === 1) return { owner: repos[0].owner.login, repo: repos[0].name, branch: "" };
      var hosts = siteHosts();
      return Promise.all(repos.map(function (item) {
        var path = "/repos/" + encodeURIComponent(item.owner.login) + "/" + encodeURIComponent(item.name) + "/pages";
        return github(token, path).then(function (pages) {
          var cname = String(pages && pages.cname || "").toLowerCase();
          return hosts.indexOf(cname) !== -1 ? item : null;
        }).catch(function () { return null; });
      })).then(function (found) {
        var match = null;
        found.forEach(function (item) { if (item && !match) match = item; });
        if (!match) return null;
        return { owner: match.owner.login, repo: match.name, branch: "" };
      });
    }).catch(function (error) {
      if (error && error.status === 401) throw error;
      return null;
    });
  }

  function explainStatus(status, data, path) {
    if (status === 401) return "Ключ не подошёл. Создайте новый и вставьте его снова.";
    if (status === 403) return "Ключу не хватает права менять файлы. В токене включите Contents: Read and write.";
    if (status === 404 && path.indexOf("/contents/") !== -1) return "Файл на сайте не найден.";
    if (status === 404 && path.indexOf("/git/ref") !== -1) return "Ветка не найдена. Проверьте её название.";
    if (status === 404) return "Репозиторий не найден. Проверьте владельца, название и что ключ к нему подходит.";
    if (status === 409 || status === 422) return "Сайт только что обновили. Нажмите ещё раз.";
    return "Не получилось сохранить." + (data && data.message ? " " + data.message : "");
  }

  function github(token, path, options) {
    return fetch("https://api.github.com" + path, {
      method: (options && options.method) || "GET",
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: "Bearer " + token,
        "X-GitHub-Api-Version": "2022-11-28",
        "Content-Type": "application/json"
      },
      body: options && options.body ? JSON.stringify(options.body) : undefined
    }).then(function (response) {
      return response.text().then(function (text) {
        var data = {};
        if (text) {
          try { data = JSON.parse(text); } catch (error) { data = {}; }
        }
        if (!response.ok) throw fail(explainStatus(response.status, data, path), response.status);
        return data;
      });
    });
  }

  function repoReady() {
    var token = storageGet(sessionStorage, TOKEN_KEY);
    if (!token) return Promise.reject(needKey(false));
    var known = knownRepo();
    var pending = known ? Promise.resolve(known) : discoverRepo(token);
    return pending.then(function (repo) {
      if (!repo) return Promise.reject(needKey(true));
      if (!known) storageSet(localStorage, REPO_KEY, JSON.stringify({ owner: repo.owner, repo: repo.repo, branch: repo.branch || "" }));
      var base = "/repos/" + encodeURIComponent(repo.owner) + "/" + encodeURIComponent(repo.repo);
      return github(token, base).then(function (meta) {
        var ready = {
          token: token,
          owner: repo.owner,
          repo: repo.repo,
          branch: repo.branch || meta.default_branch || "main",
          root: ""
        };
        if (repo.branch) return ready;
        return github(token, base + "/pages").then(function (pages) {
          var source = pages && pages.source ? pages.source : {};
          if (source.branch) ready.branch = source.branch;
          if (source.path === "/docs") ready.root = "docs/";
          return ready;
        }).catch(function () { return ready; });
      });
    });
  }

  function repoPath(repo, path) {
    return "/repos/" + encodeURIComponent(repo.owner) + "/" + encodeURIComponent(repo.repo) + path;
  }

  function readRepoFile(repo, path) {
    path = (repo.root || "") + path;
    return github(repo.token, repoPath(repo, "/contents/" + path.split("/").map(encodeURIComponent).join("/") + "?ref=" + encodeURIComponent(repo.branch))).then(function (data) {
      if (data.content) return data.content.replace(/\s/g, "");
      if (!data.sha) throw fail("Не получилось прочитать файл на сайте.");
      return github(repo.token, repoPath(repo, "/git/blobs/" + data.sha)).then(function (blob) {
        return (blob.content || "").replace(/\s/g, "");
      });
    });
  }

  function readRepoText(repo, path) {
    return readRepoFile(repo, path).then(base64ToText);
  }

  function bust(html, id, version) {
    var needle = "images/photos/" + id + ".jpg";
    if (html.indexOf(needle) === -1) return html;
    var pattern = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?:\\?v=\\d+)?", "g");
    return html.replace(pattern, needle + "?v=" + version);
  }

  function commitFiles(repo, files, message) {
    return github(repo.token, repoPath(repo, "/git/ref/heads/" + repo.branch.split("/").map(encodeURIComponent).join("/"))).then(function (ref) {
      var parent = ref.object.sha;
      return github(repo.token, repoPath(repo, "/git/commits/" + parent)).then(function (commit) {
        var writes = files.map(function (file) {
          return github(repo.token, repoPath(repo, "/git/blobs"), {
            method: "POST",
            body: { content: file.content, encoding: "base64" }
          }).then(function (blob) {
            return { path: file.path, mode: "100644", type: "blob", sha: blob.sha };
          });
        });
        return Promise.all(writes).then(function (treeItems) {
          treeItems.forEach(function (item) { item.path = (repo.root || "") + item.path; });
          return github(repo.token, repoPath(repo, "/git/trees"), {
            method: "POST",
            body: { base_tree: commit.tree.sha, tree: treeItems }
          });
        }).then(function (tree) {
          return github(repo.token, repoPath(repo, "/git/commits"), {
            method: "POST",
            body: { message: message, tree: tree.sha, parents: [parent] }
          });
        }).then(function (next) {
          return github(repo.token, repoPath(repo, "/git/refs/heads/" + repo.branch.split("/").map(encodeURIComponent).join("/")), {
            method: "PATCH",
            body: { sha: next.sha }
          });
        });
      });
    });
  }

  function pageNames(id) {
    return id.indexOf("staff-") === 0 ? ["staff.html"] : ["index.html"];
  }

  function publishPhoto(slot, blob) {
    var version = String(Date.now());
    var photoPath = "images/photos/" + slot.id + ".jpg";
    var backupPath = "images/photos/backups/" + slot.id + ".jpg";
    return repoReady().then(function (repo) {
      return Promise.all([
        blob.arrayBuffer().then(function (buffer) { return bytesToBase64(new Uint8Array(buffer)); }),
        readRepoFile(repo, photoPath).catch(function (error) {
          if (error.status === 404) return "";
          throw error;
        }),
        Promise.all(pageNames(slot.id).map(function (page) {
          return readRepoText(repo, page).then(function (html) {
            return { path: page, html: html };
          });
        })),
        readRepoText(repo, "images/photos/backups.json").catch(function (error) {
          if (error.status === 404) return "{}";
          throw error;
        })
      ]).then(function (parts) {
        var nextPhoto = parts[0];
        var previousPhoto = parts[1];
        var pages = parts[2];
        var manifest = {};
        try { manifest = JSON.parse(parts[3]); } catch (error) { manifest = {}; }
        if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) manifest = {};
        var files = [{ path: photoPath, content: nextPhoto }];
        if (previousPhoto) {
          files.push({ path: backupPath, content: previousPhoto });
          manifest[slot.id] = true;
        }
        pages.forEach(function (page) {
          var updated = bust(page.html, slot.id, version);
          if (updated !== page.html) files.push({ path: page.path, content: textToBase64(updated) });
        });
        files.push({ path: "images/photos/backups.json", content: textToBase64(JSON.stringify(manifest, null, 2) + "\n") });
        return commitFiles(repo, files, "Обновить фото «" + slot.label + "»").then(function () {
          return { version: version, backup: Boolean(previousPhoto), blob: blob };
        });
      });
    });
  }

  function publishUndo(slot) {
    var version = String(Date.now());
    var photoPath = "images/photos/" + slot.id + ".jpg";
    var backupPath = "images/photos/backups/" + slot.id + ".jpg";
    return repoReady().then(function (repo) {
      return Promise.all([
        readRepoFile(repo, photoPath),
        readRepoFile(repo, backupPath).catch(function (error) {
          if (error.status === 404) throw fail("Предыдущего фото нет.");
          throw error;
        }),
        Promise.all(pageNames(slot.id).map(function (page) {
          return readRepoText(repo, page).then(function (html) { return { path: page, html: html }; });
        }))
      ]).then(function (parts) {
        var files = [
          { path: photoPath, content: parts[1] },
          { path: backupPath, content: parts[0] }
        ];
        parts[2].forEach(function (page) {
          var updated = bust(page.html, slot.id, version);
          if (updated !== page.html) files.push({ path: page.path, content: textToBase64(updated) });
        });
        return commitFiles(repo, files, "Вернуть фото «" + slot.label + "»").then(function () {
          return { version: version, photo: parts[1] };
        });
      });
    });
  }

  function applySavedPhoto(slot, version, blob, hasBackup) {
    versions[slot.id] = version;
    if (hasBackup) backups[slot.id] = true;
    slot.backup = Boolean(backups[slot.id]);
    previews[slot.id] = URL.createObjectURL(blob);
    setFresh(slot.id, false);
    slot.src = previews[slot.id];
    var image = board.querySelector('[data-slot="' + slot.id + '"] img');
    if (image) image.src = slot.src;
    var cell = board.querySelector('[data-slot="' + slot.id + '"]');
    cell = cell && cell.parentNode;
    if (slot.backup && cell && !cell.querySelector("[data-undo]")) cell.appendChild(undoButton(slot.id));
  }

  function showModalError(text) {
    saveButton.disabled = false;
    saveButton.textContent = "Поставить на сайт";
    modalError.hidden = false;
    modalError.textContent = text;
  }

  function openKey(label, askRepo) {
    var repo = knownRepo();
    var repoLine = document.getElementById("key-repo");
    var fields = document.getElementById("key-repo-fields");
    var other = document.getElementById("key-other");
    document.getElementById("key-save").textContent = label || "Записать фото";
    if (repo && !askRepo) {
      repoLine.hidden = false;
      repoLine.textContent = "Репозиторий: " + repo.owner + "/" + repo.repo;
      fields.hidden = true;
      other.hidden = false;
      other.textContent = "Указать другой репозиторий";
    } else if (!askRepo) {
      repoLine.hidden = false;
      repoLine.textContent = "Адрес: " + location.host + "/admin";
      fields.hidden = true;
      other.hidden = false;
      other.textContent = "Указать репозиторий";
    } else {
      repoLine.hidden = true;
      fields.hidden = false;
      other.hidden = true;
    }
    keyError.hidden = !askRepo;
    if (askRepo) keyError.textContent = "Не удалось найти репозиторий этого сайта. Укажите владельца и название.";
    keyModal.hidden = false;
    document.body.style.overflow = "hidden";
    keyModal.querySelector("[name=token]").focus();
  }

  function closeKey() {
    keyModal.hidden = true;
    document.body.style.overflow = modal.hidden ? "" : "hidden";
    queued = null;
    enableUndo();
    if (!modal.hidden) {
      saveButton.disabled = false;
      saveButton.textContent = "Поставить на сайт";
    }
  }

  function setFresh(id, value) {
    if (!site) return;
    site.events.forEach(function (event) {
      event.photos.forEach(function (photo) {
        if (photo.id === id) { if (value) photo.fresh = true; else delete photo.fresh; }
      });
      event.steps.forEach(function (step) {
        if (step.id === id) { if (value) step.fresh = true; else delete step.fresh; }
      });
    });
    site.staff.roles.forEach(function (role) {
      if (role.photo === id) { if (value) role.fresh = true; else delete role.fresh; }
    });
  }

  function freshIds() {
    var ids = [];
    site.events.forEach(function (event) {
      event.photos.forEach(function (photo) { if (photo.fresh) ids.push(photo.id); });
      event.steps.forEach(function (step) { if (step.fresh) ids.push(step.id); });
    });
    site.staff.roles.forEach(function (role) { if (role.fresh) ids.push(role.photo); });
    return ids;
  }

  var placeholderCache = null;
  function placeholderBase64() {
    if (placeholderCache) return placeholderCache;
    placeholderCache = fetch("../images/photos/placeholder.jpg").then(function (response) {
      if (!response.ok) throw fail("Не найден запасной кадр для нового фото.");
      return response.arrayBuffer();
    }).then(function (buffer) {
      return bytesToBase64(new Uint8Array(buffer));
    });
    return placeholderCache;
  }

  function trimInPlace(value) {
    if (Array.isArray(value)) {
      value.forEach(function (item, index) {
        if (typeof item === "string") value[index] = item.trim();
        else trimInPlace(item);
      });
      return;
    }
    if (!value || typeof value !== "object") return;
    Object.keys(value).forEach(function (key) {
      if (typeof value[key] === "string") value[key] = value[key].trim();
      else trimInPlace(value[key]);
    });
  }

  function badId(id) {
    return !/^[a-z][a-z0-9-]*$/.test(String(id || ""));
  }

  function validateSite() {
    if (!site.events.length) return "Нужно хотя бы одно мероприятие.";
    var seen = {};
    var index;
    for (index = 0; index < site.events.length; index += 1) {
      var event = site.events[index];
      if (badId(event.id)) return "Некорректное мероприятие.";
      if (!event.name) return "У мероприятия должно быть название.";
      if (!event.photos.length) return "У «" + event.name + "» должно остаться фото.";
      if (!event.steps.length) return "У «" + event.name + "» должен остаться хотя бы один шаг расписания.";
      if (seen[event.id]) return "Мероприятие повторяется.";
      seen[event.id] = true;
      event.tags = (event.tags || []).filter(Boolean);
      event.photos.forEach(function (photo) { if (badId(photo.id)) throw fail("Некорректное фото."); });
      event.steps.forEach(function (step) {
        if (badId(step.id)) throw fail("Некорректный шаг.");
        if (!step.name) throw fail("У шага в «" + event.name + "» должно быть название.");
      });
    }
    if (!site.staff.roles.length) return "Нужна хотя бы одна роль.";
    for (index = 0; index < site.staff.roles.length; index += 1) {
      var role = site.staff.roles[index];
      if (badId(role.id) || badId(role.photo)) return "Некорректная роль.";
      if (!role.name) return "У роли должно быть название.";
      if (!role.tasks.length) return "У «" + role.name + "» должна остаться хотя бы одна задача.";
      role.tasks.forEach(function (task) {
        if (!task.title) throw fail("У задачи роли «" + role.name + "» должно быть название.");
      });
    }
    return "";
  }

  function replaceMarked(html, name, inner) {
    var start = "<!--cms:" + name + "-->";
    var end = "<!--/cms:" + name + "-->";
    var from = html.indexOf(start);
    var to = html.indexOf(end);
    if (from < 0 || to < from) throw fail("На странице не найден блок «" + name + "».");
    return html.slice(0, from + start.length) + "\n" + inner + "\n" + html.slice(to);
  }

  function publishContent() {
    if (!window.EventContent) return Promise.reject(fail("Не загрузился модуль текстов."));
    trimInPlace(site);
    var problem = "";
    try { problem = validateSite(); } catch (error) { return Promise.reject(error); }
    if (problem) return Promise.reject(fail(problem));
    var fresh = freshIds();
    fresh.forEach(function (id) { setFresh(id, false); });
    var payload = JSON.stringify(site, null, 2) + "\n";
    return repoReady().then(function (repo) {
      return Promise.all([
        readRepoText(repo, "index.html"),
        readRepoText(repo, "staff.html"),
        fresh.length ? placeholderBase64() : Promise.resolve("")
      ]).then(function (parts) {
        var indexHtml = replaceMarked(parts[0], "flow", EventContent.flow(site, versions));
        indexHtml = replaceMarked(indexHtml, "timing", EventContent.timing(site, versions));
        indexHtml = replaceMarked(indexHtml, "staff-teaser", EventContent.teaser(site));
        var files = [
          { path: "content.json", content: textToBase64(payload) },
          { path: "index.html", content: textToBase64(indexHtml) },
          { path: "staff.html", content: textToBase64(replaceMarked(parts[1], "staff", EventContent.staff(site, versions))) }
        ];
        fresh.forEach(function (id) {
          files.push({ path: "images/photos/" + id + ".jpg", content: parts[2] });
        });
        return commitFiles(repo, files, "Обновить тексты и состав страниц");
      });
    }).then(function () {
      dirty = false;
      saveNote.textContent = "Сохранили. Посетители увидят правки примерно через минуту.";
      setStatus("Текст и состав записаны. На сайте они появятся примерно через минуту.", false);
    }).catch(function (error) {
      fresh.forEach(function (id) { setFresh(id, true); });
      throw error;
    });
  }

  function handleJobError(error, where) {
    if (error && (error.needKey || error.status === 401)) {
      if (error.status === 401) storageRemove(sessionStorage, TOKEN_KEY);
      openKey(where === "undo" ? "Вернуть фото" : where === "password" ? "Сохранить пароль" : where === "content" ? "Поставить на сайт" : "Записать фото", error.askRepo);
      if (error.status === 401) {
        keyError.hidden = false;
        keyError.textContent = error.message;
      }
      return;
    }
    var message = error && error.fail ? error.message : "Не получилось сохранить. Проверьте интернет и попробуйте ещё раз.";
    if (where === "replace") showModalError(message);
    else setStatus(message, true);
  }

  function enableUndo() {
    document.querySelectorAll("[data-undo]").forEach(function (button) { button.disabled = false; });
  }

  function runQueued() {
    var job = queued;
    if (!job) return Promise.resolve();
    return job.work().then(function (result) {
      if (queued === job) queued = null;
      return job.done(result);
    }).catch(function (error) {
      var waitingForKey = error && (error.needKey || error.status === 401);
      if (!waitingForKey && queued === job) queued = null;
      handleJobError(error, job.where);
      if (!waitingForKey) enableUndo();
    });
  }

  document.getElementById("login-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var password = document.getElementById("login-password").value;
    passwordMatches(password).then(function (ok) {
      if (!ok) {
        showLoginError("Неверный пароль.");
        return;
      }
      storageSet(sessionStorage, AUTH_FLAG, "1");
      showLoginError("");
      document.getElementById("login-password").value = "";
      showApp();
    });
  });

  document.getElementById("logout").addEventListener("click", function () {
    storageRemove(sessionStorage, AUTH_FLAG);
    closeModal();
    closeKey();
    showGate();
  });

  document.querySelectorAll(".sections button").forEach(function (button) {
    button.addEventListener("click", function () {
      sectionId = button.getAttribute("data-section");
      render();
      var nextFormat = formatBySection[sectionId] || "";
      setHash("#" + sectionId + (nextFormat ? "-" + nextFormat : ""));
    });
  });

  document.getElementById("work").addEventListener("click", function (event) {
    var undo = event.target.closest("[data-undo]");
    if (undo) {
      var undoId = undo.getAttribute("data-undo");
      var slot = slotById(undoId);
      undo.disabled = true;
      queued = {
        where: "undo",
        work: function () { return publishUndo(slot); },
        done: function (result) {
          enableUndo();
          versions[slot.id] = result.version;
          var binary = atob(result.photo);
          var bytes = new Uint8Array(binary.length);
          for (var index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
          previews[slot.id] = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
          slot.src = previews[slot.id];
          var image = document.querySelector('#work [data-slot="' + undoId + '"] img');
          if (image) image.src = slot.src;
          setStatus("Вернули предыдущее фото «" + slot.label + "». На сайте оно появится примерно через минуту.", false);
        }
      };
      runQueued();
      return;
    }
    var shot = event.target.closest("[data-slot]");
    if (!shot) return;
    fileInput.dataset.slot = shot.getAttribute("data-slot");
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", function () {
    if (fileInput.files[0]) openPreview(fileInput.files[0]);
  });

  document.getElementById("modal-cancel").addEventListener("click", closeModal);
  document.getElementById("modal-other").addEventListener("click", function () {
    fileInput.value = "";
    fileInput.click();
  });
  saveButton.addEventListener("click", function () {
    if (!pendingFile || !pendingSlot) return;
    var savedSlot = pendingSlot;
    saveButton.disabled = true;
    saveButton.textContent = "Сохраняем…";
    modalError.hidden = true;
    prepareJpeg(pendingFile, savedSlot.max).then(function (blob) {
      pendingBlob = blob;
      queued = {
        where: "replace",
        work: function () { return publishPhoto(savedSlot, blob); },
        done: function (result) {
          applySavedPhoto(savedSlot, result.version, result.blob, result.backup);
          setStatus("Фото «" + savedSlot.label + "» уже записано. На сайте оно появится примерно через минуту.", false);
          closeModal();
        }
      };
      return runQueued();
    }).catch(function (error) {
      showModalError(error && error.fail ? error.message : "Не получилось подготовить фото.");
    });
  });

  document.getElementById("key-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var form = event.currentTarget;
    var token = form.token.value.trim();
    if (!token) return;
    var fields = document.getElementById("key-repo-fields");
    if (!fields.hidden) {
      var owner = form.owner.value.trim();
      var repoName = form.repo.value.trim();
      var branch = form.branch.value.trim();
      if (!owner || !repoName) {
        keyError.hidden = false;
        keyError.textContent = "Нужны владелец и название репозитория.";
        return;
      }
      storageSet(localStorage, REPO_KEY, JSON.stringify({ owner: owner, repo: repoName, branch: branch }));
    }
    storageSet(sessionStorage, TOKEN_KEY, token);
    form.token.value = "";
    keyModal.hidden = true;
    document.body.style.overflow = modal.hidden ? "" : "hidden";
    document.getElementById("forget-key").hidden = false;
    runQueued();
  });

  document.getElementById("key-cancel").addEventListener("click", closeKey);
  document.getElementById("key-other").addEventListener("click", function () {
    document.getElementById("key-repo-fields").hidden = false;
    document.getElementById("key-other").hidden = true;
  });

  document.getElementById("password-form").addEventListener("submit", function (event) {
    event.preventDefault();
    var form = event.currentTarget;
    var current = form.current.value;
    var next = form.next.value;
    var again = form.again.value;
    if (Array.from(next).length < 8) {
      setStatus("Новый пароль должен быть не короче 8 символов.", true);
      return;
    }
    if (next !== again) {
      setStatus("Новый пароль два раза введён по-разному.", true);
      return;
    }
    passwordMatches(current).then(function (ok) {
      if (!ok) {
        setStatus("Текущий пароль не подошёл.", true);
        return;
      }
      var salt = randomHex(16);
      return sha256(salt + next).then(function (hash) {
        var body = JSON.stringify({ salt: salt, hash: hash }, null, 2) + "\n";
        queued = {
          where: "password",
          work: function () {
            return repoReady().then(function (repo) {
              return commitFiles(repo, [{ path: "admin/auth.json", content: textToBase64(body) }], "Сменить пароль панели");
            });
          },
          done: function () {
            auth = { salt: salt, hash: hash };
            form.reset();
            setStatus("Пароль изменён.", false);
          }
        };
        return runQueued();
      });
    }).catch(function (error) {
      handleJobError(error, "password");
    });
  });

  document.getElementById("forget-key").addEventListener("click", function () {
    storageRemove(sessionStorage, TOKEN_KEY);
    document.getElementById("forget-key").hidden = true;
    setStatus("Ключ GitHub забыт в этом браузере.", false);
  });

  saveContentButton.addEventListener("click", function () {
    if (queued) {
      setStatus("Подождите, предыдущее сохранение ещё идёт.", true);
      return;
    }
    saveContentButton.disabled = true;
    queued = {
      where: "content",
      work: publishContent,
      done: function () {
        saveContentButton.disabled = false;
        render();
      }
    };
    runQueued().then(function () { saveContentButton.disabled = false; });
  });

  document.getElementById("confirm-no").addEventListener("click", closeConfirm);

  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape") return;
    if (!confirmModal.hidden) closeConfirm();
    else if (!keyModal.hidden) closeKey();
    else if (!modal.hidden) closeModal();
  });

  document.addEventListener("dragover", function (event) { event.preventDefault(); });
  document.addEventListener("drop", function (event) {
    if (!event.target.closest || !event.target.closest(".cell")) event.preventDefault();
  });

  fetch("auth.json", { cache: "no-store" }).then(function (response) {
    return response.ok ? response.json() : null;
  }).then(function (data) {
    if (data && data.salt && data.hash) auth = { salt: String(data.salt), hash: String(data.hash) };
  }).catch(function () { return null; }).then(function () {
    if (storageGet(sessionStorage, AUTH_FLAG) === "1") showApp();
    else showGate();
  });
})();
