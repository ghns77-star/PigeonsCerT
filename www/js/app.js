import * as U from "./utils.js";
import * as DB from "./db.js";
import { saveAndShare, safeFilename } from "./native.js";
import { buildCertificatesPdf, ancestorHtml } from "./certificate.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = U.escapeHtml;
// bdi: يمنع اختلاط اتجاه الأرقام/الشرطات مع النص العربي (مثل 55-2027)
const bd = (x) => `<bdi>${esc(x)}</bdi>`;

/* =====================================================================
   حالة التطبيق
   ===================================================================== */
const SEARCH_FIELDS = [
  ["الكل (فرد / أب / أم / جد / جدة)", "__all__"],
  ["رقم الحجل", "ring_number"], ["اسم الطير", "name"],
  ["رقم حجل الأب", "father_ring"], ["رقم حجل الأم", "mother_ring"],
  ["جد الطير (من الأب)", "p_paternal_gfather"], ["جدة الطير (من الأب)", "p_paternal_gmother"],
  ["جد الطير (من الأم)", "m_maternal_gfather"], ["جدة الطير (من الأم)", "m_maternal_gmother"],
];

const SORT_FIELDS = [
  ["الترتيب: الإضافة", "id"], ["رقم الحجل", "ring_number"],
  ["لون الحجل", "ring_color"], ["الاسم", "name"], ["الجنس", "gender"],
  ["لون الريش", "color"], ["السلالة", "strain"],
  ["تاريخ وضع البيضة", "egg_date"], ["تاريخ الفقس", "hatch_date"],
  ["الأب", "father_ring"], ["الأم", "mother_ring"], ["الملاحظات", "notes"],
];

const ADV_FIELDS = [
  ["رقم الحجل", "ring_number"], ["لون الحجل", "ring_color"],
  ["اسم الطير", "name"], ["الجنس", "gender"], ["لون الريش", "color"],
  ["السلالة", "strain"], ["تاريخ وضع البيضة", "egg_date"],
  ["تاريخ الفقس", "hatch_date"], ["رقم حجل الأب", "father_ring"],
  ["رقم حجل الأم", "mother_ring"], ["جد الطير (من الأب)", "p_paternal_gfather"],
  ["جدة الطير (من الأب)", "p_paternal_gmother"], ["جد الطير (من الأم)", "m_maternal_gfather"],
  ["جدة الطير (من الأم)", "m_maternal_gmother"], ["صندوق العش", "nest_box"],
  ["نتائج السباقات", "race_results"], ["اسم اللوفت", "loft_name"],
  ["ملاحظات", "notes"],
];
// البحث باسم الأب/الأم/الأجداد عبر رقم الحجل المرتبط بسجل الطائر نفسه
const ADV_RELATED = [
  ["اسم الأب", "father_ring"], ["اسم الأم", "mother_ring"],
  ["اسم جد الطير (من الأب)", "p_paternal_gfather"], ["اسم جدة الطير (من الأب)", "p_paternal_gmother"],
  ["اسم جد الطير (من الأم)", "m_maternal_gfather"], ["اسم جدة الطير (من الأم)", "m_maternal_gmother"],
];

const state = {
  all: [],
  photoIds: new Set(),
  selected: new Set(),
  sort: { key: "id", reverse: true }, // الأحدث إضافةً أولاً
  filter: null, // {type:'basic',field,keyword} | {type:'adv',criteria:[[field,value,related]]}
  tab: "pigeons",
  treatments: [],
  pairings: [],
  selT: new Set(), // تحديد العلاجات
  selP: new Set(), // تحديد مقترحات الاقتران
  selO: new Set(), // تحديد الطيور الخارجة
};

const isOut = (p) => !!p.out;
const activePigeons = () => state.all.filter((p) => !isOut(p));
const todayISO = () => U.toISO(new Date());

/* =====================================================================
   أدوات الواجهة
   ===================================================================== */
function toast(msg, ms = 2600) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove("show"), ms);
}

function busy(msg) {
  $("#busyMsg").textContent = msg || "";
  $("#busy").hidden = false;
  return {
    set: (m) => ($("#busyMsg").textContent = m),
    done: () => ($("#busy").hidden = true),
  };
}

const sheets = [];
function openSheet(title, bodyEl, opts = {}) {
  const el = document.createElement("div");
  el.className = "sheet";
  el.style.zIndex = String(100 + sheets.length);
  el.innerHTML =
    `<div class="sheet-head"><button class="icon-btn" data-close aria-label="إغلاق">✕</button>` +
    `<h2>${esc(title)}</h2></div><div class="sheet-body"></div>`;
  $(".sheet-body", el).appendChild(bodyEl);
  $("#sheetRoot").appendChild(el);
  const api = {
    el,
    close() {
      const i = sheets.indexOf(api);
      if (i >= 0) sheets.splice(i, 1);
      el.remove();
      if (opts.onClose) opts.onClose();
    },
  };
  $("[data-close]", el).onclick = api.close;
  sheets.push(api);
  return api;
}

function openMenu(title, items) {
  const body = document.createElement("div");
  body.className = "menu-list";
  const sh = openSheet(title, body);
  items.forEach(([label, fn]) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = label;
    b.onclick = () => { sh.close(); fn(); };
    body.appendChild(b);
  });
}

function pickFile(accept) {
  return new Promise((resolve) => {
    const inp = $("#filePicker");
    inp.value = "";
    inp.accept = accept || "";
    inp.onchange = () => resolve(inp.files && inp.files[0] ? inp.files[0] : null);
    inp.click();
  });
}

/* =====================================================================
   الطيور: تحميل، تصفية، ترتيب، عرض
   ===================================================================== */
async function loadPigeons() {
  state.all = await DB.getPigeons();
  state.photoIds = new Set(await DB.getPhotoIds());
  state.selected.clear();
  state.selO.clear();
  renderPigeons();
  renderOutgoing();
  renderPairings(); // أسماء الطيور تظهر بجانب أرقام الحجل في المقترحات
}

function filteredRows() {
  const f = state.filter;
  let rows = activePigeons();
  if (f && f.type === "basic" && f.field === "__all__") {
    // الطائر نفسه، أو أبوه/أمه/أجداده، أو اسم الطائر المرتبط برقم الحجل
    const kw = U.normalizeDigits(f.keyword).toLowerCase();
    const has = (v) => String(v ?? "").toLowerCase().includes(kw);
    const rels = ["father_ring", "mother_ring", "p_paternal_gfather",
      "p_paternal_gmother", "m_maternal_gfather", "m_maternal_gmother"];
    const matchedRings = new Set(
      state.all.filter((r) => r.ring_number && has(r.name)).map((r) => r.ring_number));
    rows = rows.filter((p) =>
      has(p.ring_number) || has(p.name) || rels.some((k) => has(p[k]) ||
        (p[k] && matchedRings.has(p[k]))));
  } else if (f && f.type === "basic") {
    const kw = U.normalizeDigits(f.keyword).toLowerCase();
    rows = rows.filter((p) => String(p[f.field] ?? "").toLowerCase().includes(kw));
  } else if (f && f.type === "adv") {
    const namesByRing = new Map();
    state.all.forEach((p) => {
      if (p.ring_number) {
        if (!namesByRing.has(p.ring_number)) namesByRing.set(p.ring_number, []);
        namesByRing.get(p.ring_number).push(String(p.name || "").toLowerCase());
      }
    });
    rows = rows.filter((p) =>
      f.criteria.every(([field, val, related]) =>
        related
          ? (namesByRing.get(p[field]) || []).some((n) => n.includes(val))
          : String(p[field] ?? "").toLowerCase().includes(val)));
  }
  const { key, reverse } = state.sort;
  const sorted = [...rows].sort((a, b) => {
    if (key === "id") return a.id - b.id;
    const va = String(a[key] ?? "").toLowerCase();
    const vb = String(b[key] ?? "").toLowerCase();
    return va < vb ? -1 : va > vb ? 1 : 0;
  });
  return reverse ? sorted.reverse() : sorted;
}

function renderPigeons() {
  const rows = filteredRows();
  const list = $("#pigeonList");
  $("#countLine").textContent =
    `عدد الطيور: ${rows.length}` +
    (rows.length !== activePigeons().length ? ` من ${activePigeons().length}` : "");

  if (!rows.length) {
    list.innerHTML = `<div class="empty">${
      activePigeons().length ? "لا توجد نتائج مطابقة." : "لا توجد طيور بعد. اضغط ＋ لإضافة أول طير."
    }</div>`;
  } else {
    list.innerHTML = rows.map((p) => {
      const hex = U.ringColorHex(p.ring_color);
      const sel = state.selected.has(p.id) ? " selected" : "";
      // قبل يوم الفقس: عبارة (باذن الله) + عدّاد تنازلي + لون مغاير للبطاقة؛ تختفي كلها يوم الفقس
      const cd = U.hatchCountdown(p.hatch_date);
      const age = U.birdAgeDays(p.hatch_date);
      const dates = [
        p.egg_date ? `🥚 ${bd(p.egg_date)}` : "",
        p.hatch_date ? `🐣 ${bd(p.hatch_date)}${cd !== null ? " (باذن الله)" : ""}` : "",
      ].filter(Boolean).join("  ");
      const meta = [p.gender, p.color, p.strain].filter(Boolean).map(esc).join(" • ");
      const parents = [
        p.father_ring ? `الأب: ${bd(p.father_ring)}` : "",
        p.mother_ring ? `الأم: ${bd(p.mother_ring)}` : "",
      ].filter(Boolean).join("   ");
      return `<article class="card${cd !== null ? " incubating" : ""}${sel}" data-id="${p.id}">
        <span class="box"></span>
        <span class="swatch" style="background:${hex}"></span>
        <div class="info">
          <div class="l1"><b>${bd(p.ring_number || "[بدون حجل]")}</b>
            <span class="nm">${esc(p.name || "")}</span></div>
          ${meta ? `<div class="m">${meta}</div>` : ""}
          ${dates ? `<div class="m">${dates}</div>` : ""}
          ${cd !== null ? `<div class="m cd">⏳ متبقي ${esc(U.countPhrase(cd, "يوم"))} للفقس</div>` : ""}
          ${age !== null ? `<div class="m age">🕒 ${esc(U.ageText(age))}</div>` : ""}
          ${parents ? `<div class="m">${parents}</div>` : ""}
          ${p.notes ? `<div class="m">📝 ${esc(p.notes)}</div>` : ""}
        </div>
        ${state.photoIds.has(p.id) ? '<span class="cam">📷</span>' : ""}
      </article>`;
    }).join("");
  }
  updateSelUI();
  updateFilterBanner();
  $("#sortDir").textContent = state.sort.reverse ? "▼" : "▲";
}

function updateFilterBanner() {
  const f = state.filter;
  const b = $("#filterBanner");
  if (f && f.type === "adv") {
    b.hidden = false;
    $("#filterText").textContent = `بحث متقدم نشط (${f.criteria.length} معايير)`;
  } else b.hidden = true;
}

const SELBARS = {
  pigeons: [["edit", "✏️ تعديل"], ["copy", "📋 نسخ"], ["move", "🚪 نقل"], ["tree", "🌳 النسب"],
    ["cert", "🖨️ شهادة"], ["del", "🗑️ حذف", "danger"]],
  outgoing: [["edit", "✏️ تعديل"], ["back", "↩️ إرجاع للسجل"], ["tree", "🌳 النسب"],
    ["cert", "🖨️ شهادة"], ["del", "🗑️ حذف", "danger"]],
  treatments: [["edit", "✏️ تعديل"], ["copy", "📋 نسخ"], ["del", "🗑️ حذف", "danger"]],
  pairings: [["edit", "✏️ تعديل"], ["copy", "📋 نسخ"], ["del", "🗑️ حذف", "danger"]],
};

const currentSel = () =>
  state.tab === "pigeons" ? state.selected
    : state.tab === "treatments" ? state.selT
      : state.tab === "outgoing" ? state.selO : state.selP;

function updateSelUI() {
  const n = currentSel().size;
  const bar = $("#selbar");
  bar.hidden = n === 0;
  if (n) {
    bar.innerHTML = `<span id="selCount" class="selcount">${n} محدد</span>` +
      SELBARS[state.tab].map(([act, label, cls]) =>
        `<button data-act="${act}"${cls ? ` class="${cls}"` : ""}>${label}</button>`).join("");
  }
  $("#fab").hidden = n > 0 || state.tab === "outgoing";
}

function toggleSelect(id) {
  if (state.selected.has(id)) state.selected.delete(id);
  else state.selected.add(id);
  const el = $(`#pigeonList .card[data-id="${id}"]`);
  if (el) el.classList.toggle("selected", state.selected.has(id));
  updateSelUI();
}

function orderedSelectedIds() {
  return filteredRows().map((p) => p.id).filter((id) => state.selected.has(id));
}

/* =====================================================================
   نموذج الطير (إضافة / تعديل / نسخ)
   ===================================================================== */
const FORM_FIELDS = [
  ["اسم الحمام/الطير أو التعريف", "name", "text"],
  ["الجنس (ذكر/أنثى)", "gender", "gender"],
  ["لون الريش", "color", "text"],
  ["السلالة", "strain", "text"],
  ["تاريخ وضع البيضة", "egg_date", "date"],
  ["تاريخ الفقس", "hatch_date", "date"],
  ["رقم حجل الأب", "father_ring", "anc"],
  ["رقم حجل الأم", "mother_ring", "anc"],
  ["جد الطير (من الأب - Paternal G-Father)", "p_paternal_gfather", "anc"],
  ["جدة الطير (من الأب - Paternal G-Mother)", "p_paternal_gmother", "anc"],
  ["جد الطير (من الأم - Maternal G-Father)", "m_maternal_gfather", "anc"],
  ["جدة الطير (من الأم - Maternal G-Mother)", "m_maternal_gmother", "anc"],
  ["ملاحظات خاصة بالطير", "notes", "area"],
  ["رقم العش / القفص", "nest_box", "text"],
  ["نتيجة السباق / الإنجازات", "race_results", "text"],
  ["اسم المربي / اللوفت", "loft_name", "text"],
];

const OUT_REASONS = ["إهداء", "بيع", "موت", "ضياع", "تبديل", "أخرى"];

/** صف خانات النسب الثلاث: الرقم (يمين) | السنة (وسط) | لون الحجل (يسار). */
const ancRowHtml = (key, label, val) =>
  `<label class="lbl">${label} <span class="sub">| السنة | لون الحجل</span></label>
   <div class="pair-row">
     <input class="f-ring" name="${key}" value="${val(key)}" placeholder="رقم الحجل">
     <input class="f-year" name="${key}_year" value="${val(key + "_year")}" inputmode="numeric" maxlength="4" placeholder="السنة">
     <button type="button" class="color-btn anc-color" data-key="${key}" aria-label="لون الحجل"><span class="sw"></span></button>
   </div>`;

/** تصغير الصورة (أقصى بعد 1200px) وتحويلها إلى JPEG لتقليل حجم التخزين. */
async function resizeImage(file, maxDim = 1200, quality = 0.85) {
  let bmp;
  if (window.createImageBitmap) {
    bmp = await createImageBitmap(file);
  } else {
    bmp = await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error("bad image"));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = bmp.width, h = bmp.height;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const cv = document.createElement("canvas");
  cv.width = Math.max(1, Math.round(w * scale));
  cv.height = Math.max(1, Math.round(h * scale));
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
  if (bmp.close) bmp.close();
  return new Promise((res, rej) =>
    cv.toBlob((b) => (b ? res(b) : rej(new Error("toBlob failed"))), "image/jpeg", quality));
}

function openColorPicker(current, onPick, allowAuto = false) {
  const body = document.createElement("div");
  body.innerHTML =
    (allowAuto ? `<button type="button" class="btn small" id="palAuto" style="margin-bottom:8px">↩ تلقائي (من السنة)</button>` : "") +
    `<input type="search" id="palSearch" placeholder="🔍 بحث عن لون" style="width:100%">` +
    `<div class="palette-grid" id="palGrid"></div>`;
  const sh = openSheet("اختيار لون الحجل", body);
  const grid = $("#palGrid", body);
  const render = (q = "") => {
    grid.innerHTML = U.RING_COLOR_PALETTE
      .filter(([n]) => n.toLowerCase().includes(q.toLowerCase()))
      .map(([n, c]) =>
        `<button type="button" class="chip" data-n="${esc(n)}"><i style="background:${c}"></i>${esc(n)}</button>`)
      .join("");
  };
  render();
  $("#palSearch", body).oninput = (e) => render(e.target.value);
  const autoBtn = $("#palAuto", body);
  if (autoBtn) autoBtn.onclick = () => { onPick(null); sh.close(); };
  grid.onclick = (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    onPick(b.dataset.n);
    sh.close();
  };
}

async function openPigeonForm(mode, pid = null) {
  let rec = {};
  let photoBlob = null, photoChanged = false, photoUrl = null;
  if (mode !== "add") {
    rec = await DB.getPigeon(pid);
    if (!rec) return;
    // عند النسخ يبدأ السجل الجديد بدون صورة حتى لا تتكرر صورة طير على آخر
    if (mode === "edit") photoBlob = await DB.getPhoto(pid);
  }
  // رقم الحجل الافتراضي: 1 عند الإضافة و 2 عند النسخ (قابل للتعديل وللحذف)
  const val = (k) => {
    if (k === "ring_number" && mode === "add") return "1";
    if (k === "ring_number" && mode === "copy") return "2";
    return esc(rec[k] ?? "");
  };

  let ringColor = rec.ring_color || U.fciRingColorForDate();
  let hatchManual = false;
  let ringColorManual = false;
  if (mode !== "add") {
    const exp = U.ringColorForPigeon(rec.ring_year, rec.hatch_date);
    if (exp && ringColor !== exp) ringColorManual = true;
  }
  const outEdit = mode === "edit" && !!rec.out; // خانات الفقد تظهر فقط لطير في «الطيور الخارجة»

  const form = document.createElement("form");
  form.className = "form";
  form.autocomplete = "off";
  const fieldHtml = FORM_FIELDS.map(([label, key, type]) => {
    let input;
    if (type === "date") input = `<input type="date" name="${key}" value="${val(key)}">`;
    else if (type === "area") input = `<textarea name="${key}">${val(key)}</textarea>`;
    else if (type === "gender")
      input = `<input name="${key}" list="genderList" value="${val(key)}">` +
        `<datalist id="genderList"><option value="ذكر"><option value="أنثى"></datalist>`;
    else if (type === "anc") return ancRowHtml(key, label, val);
    else input = `<input name="${key}" value="${val(key)}">`;
    return `<label class="lbl">${label}</label>${input}`;
  }).join("");
  const ggHtml = U.GG_SLOTS.map(([k, label]) => ancRowHtml(k, label, val)).join("");
  const outHtml = outEdit ? `
    <label class="lbl">سبب الفقد</label>
    <input name="out_reason" list="outReasonList" value="${val("out_reason")}">
    <datalist id="outReasonList">${OUT_REASONS.map((r) => `<option value="${r}">`).join("")}</datalist>
    <label class="lbl">تاريخ الفقد</label>
    <input type="date" name="out_date" value="${val("out_date")}">` : "";

  form.innerHTML = `
    <label class="lbl">رقم الحجل <span class="sub">| سنة الولادة (اختياري)</span></label>
    <div class="pair-row">
      <input class="f-ring" name="ring_number" value="${val("ring_number")}" placeholder="رقم الحجل">
      <input class="f-year" name="ring_year" value="${val("ring_year")}" inputmode="numeric" maxlength="4" placeholder="سنة الولادة">
    </div>
    <div class="hint">سنة الولادة (4 أرقام فقط) تحدّد لون الحجل إن وُجدت، وإلا يُحسب اللون من تاريخ الفقس.</div>
    <div class="ring-row">
      <span>لون الحجل:</span>
      <button type="button" class="color-btn" id="ringBtn"><span class="sw"></span><span class="nm"></span><span>▼</span></button>
      <button type="button" class="btn small" id="ringReset" title="إعادة اللون التلقائي">🔄</button>
    </div>
    ${fieldHtml}
    <button type="button" class="btn teal expand-btn" id="ggToggle"></button>
    <div class="gg-box" id="ggBox" hidden>${ggHtml}</div>
    ${outHtml}
    <label class="lbl">صورة الحمامة (اختياري)</label>
    <div class="photo-prev" id="photoPrev"></div>
    <div class="ring-row">
      <button type="button" class="btn purple small" id="photoPick">🖼 اختيار صورة الحمامة...</button>
      <button type="button" class="btn small" id="photoClear">✖ حذف الصورة</button>
    </div>
    <div class="hint">تُحفظ الصورة مع سجل هذا الطير وتظهر في شهادته فقط.</div>
    <div class="actions">
      <button type="submit" class="btn primary">${mode === "edit" ? "حفظ التعديلات" : "حفظ البيانات"}</button>
    </div>`;

  const sheet = openSheet(
    { add: "إضافة طير جديد", edit: "تعديل بيانات طير",
      copy: "نسخ طير (سجل جديد بنفس البيانات)" }[mode],
    form,
    { onClose: () => { if (photoUrl) URL.revokeObjectURL(photoUrl); } },
  );

  const f = (name) => form.elements[name];

  // ---- لون الحجل ----
  const paintRing = () => {
    $(".sw", form).style.background = U.ringColorHex(ringColor);
    $(".nm", form).textContent = ringColor;
  };
  const setRingColor = (name, manual) => {
    ringColor = name;
    if (manual) ringColorManual = true;
    paintRing();
  };
  const updateRingFromHatch = () => {
    if (ringColorManual) return;
    const c = U.ringColorForPigeon(f("ring_year").value, f("hatch_date").value);
    if (c) setRingColor(c, false);
  };
  f("ring_year").addEventListener("input", updateRingFromHatch);
  paintRing();
  $("#ringBtn", form).onclick = () =>
    openColorPicker(ringColor, (n) => setRingColor(n, true));
  $("#ringReset", form).onclick = () => {
    ringColorManual = false;
    setRingColor(U.fciRingColorForDate(), false);
    updateRingFromHatch();
  };

  // ---- ربط التواريخ ----
  // عند تغيير تاريخ البيضة يُعاد الحساب التلقائي حتى لو عُدّل الفقس يدوياً قبلها
  let lastEgg = f("egg_date").value.trim();
  const autoHatch = () => {
    const egg = f("egg_date").value.trim();
    const exp = U.expectedHatchDate(egg, mode === "copy" ? U.HATCH_DAYS_COPY : U.HATCH_DAYS);
    const changed = egg !== lastEgg;
    if (changed) {
      lastEgg = egg;
      hatchManual = false;
      if (exp && f("hatch_date").value !== exp) f("hatch_date").value = exp;
    } else if (!hatchManual && exp && f("hatch_date").value !== exp) {
      f("hatch_date").value = exp;
    }
    updateRingFromHatch();
  };
  f("egg_date").addEventListener("input", autoHatch);
  f("egg_date").addEventListener("change", autoHatch);
  const onHatch = () => { hatchManual = true; updateRingFromHatch(); };
  f("hatch_date").addEventListener("input", onHatch);
  f("hatch_date").addEventListener("change", onHatch);

  // ---- خانات النسب: رقم | سنة | لون الحجل (+ توسيع الشجرة) ----
  const anc = {}; // key -> { color, manual }
  U.ALL_ANCESTOR_KEYS.forEach((key) => {
    const auto = () => U.ancestorAutoColor(f(key).value, f(key + "_year").value);
    const stored = mode !== "add" ? (rec[key + "_color"] || "") : "";
    const a = anc[key] = { color: stored || auto() || "", manual: false };
    if (stored && stored !== auto()) a.manual = true;
    const btn = $(`.anc-color[data-key="${key}"]`, form);
    const paint = () => {
      const sw = $(".sw", btn);
      sw.classList.toggle("empty", !a.color);
      sw.style.background = a.color ? U.ringColorHex(a.color) : "";
      btn.title = a.color || "بدون لون";
    };
    const refresh = () => { if (!a.manual) { a.color = auto() || ""; paint(); } };
    f(key).addEventListener("input", refresh);
    f(key + "_year").addEventListener("input", refresh);
    btn.onclick = () => openColorPicker(a.color, (n) => {
      if (n === null) { a.manual = false; a.color = auto() || ""; }
      else { a.manual = true; a.color = n; }
      paint();
    }, true);
    paint();
  });
  const ggBox = $("#ggBox", form), ggBtn = $("#ggToggle", form);
  const paintGg = () => {
    ggBtn.textContent = ggBox.hidden
      ? "＋ توسيع شجرة الأجداد (والدا كل جد وجدة)" : "－ طيّ شجرة الأجداد الموسّعة";
  };
  ggBox.hidden = !U.hasGreatGrandparents(rec);
  paintGg();
  ggBtn.onclick = () => { ggBox.hidden = !ggBox.hidden; paintGg(); };

  // ---- الصورة ----
  const prev = $("#photoPrev", form);
  const renderPhoto = () => {
    if (photoUrl) { URL.revokeObjectURL(photoUrl); photoUrl = null; }
    if (photoBlob) {
      photoUrl = URL.createObjectURL(photoBlob);
      prev.innerHTML = `<img src="${photoUrl}" alt="">`;
    } else prev.textContent = "لا توجد صورة";
  };
  renderPhoto();
  $("#photoPick", form).onclick = async () => {
    const file = await pickFile("image/*");
    if (!file) return;
    try {
      photoBlob = await resizeImage(file);
      photoChanged = true;
      renderPhoto();
    } catch {
      toast("الملف ليس صورة مدعومة.");
    }
  };
  $("#photoClear", form).onclick = () => {
    photoBlob = null; photoChanged = true; renderPhoto();
  };

  // ---- الحفظ ----
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {};
    for (const key of U.PIGEON_KEYS) {
      if (key === "ring_color") continue;
      data[key] = U.cleanText(U.normalizeDigits(f(key).value)) || "";
    }
    data.egg_date = U.normalizeDate(data.egg_date);
    data.hatch_date = U.normalizeDate(data.hatch_date);
    if (data.ring_year && U.parseRingYear(data.ring_year) === null) {
      alert("سنة الولادة يجب أن تكون 4 أرقام فقط (مثال: 2026).");
      return;
    }
    if (!Object.values(data).some(Boolean) && !photoBlob) {
      alert("أدخل بياناً واحداً على الأقل قبل الحفظ.");
      return;
    }
    data.ring_color = ringColor;
    // سنة ولون كل خانة نسب (الجيل الرابع يُحفظ فارغاً إن لم يُستعمل)
    for (const key of U.ALL_ANCESTOR_KEYS) {
      const ringV = U.cleanText(U.normalizeDigits(f(key).value)) || "";
      const yearV = U.cleanText(U.normalizeDigits(f(key + "_year").value)) || "";
      if (yearV && U.parseRingYear(yearV) === null) {
        alert("سنة الحجل في خانات النسب يجب أن تكون 4 أرقام فقط.");
        return;
      }
      data[key] = ringV;
      data[key + "_year"] = yearV;
      data[key + "_color"] = anc[key].color;
    }
    if (outEdit) {
      data.out_reason = U.cleanText(f("out_reason").value) || "";
      data.out_date = U.normalizeDate(U.cleanText(U.normalizeDigits(f("out_date").value)) || "");
      if (data.out_date && !U.validateDate(data.out_date)) {
        alert("تاريخ الفقد غير صحيح."); return;
      }
    }
    try {
      if (mode === "edit") {
        // نحتفظ بأي حقول أخرى في السجل (مثل علامة «طير خارج»)
        const { id: _id, ...base } = rec;
        await DB.updatePigeon(pid, { ...base, ...data });
        if (photoChanged) await DB.setPhoto(pid, photoBlob);
      } else {
        const id = await DB.addPigeon(data);
        if (photoBlob) await DB.setPhoto(id, photoBlob);
      }
    } catch (err) {
      alert("تعذّر الحفظ: " + err);
      return;
    }
    sheet.close();
    await loadPigeons();
    toast("تم الحفظ");
  });
}

/* =====================================================================
   البحث المتقدم
   ===================================================================== */
function openAdvancedSearch() {
  const options = [
    ["— اختر الحقل —", ""], ...ADV_FIELDS,
    ...ADV_RELATED.map(([l, k]) => [l, "rel:" + k]),
  ];
  const body = document.createElement("div");
  body.innerHTML = `
    <p class="hint" style="font-size:13px">أدخل معيارين أو أكثر. يمكن كتابة جزء من القيمة فقط؛
    مثلاً 26 في تاريخ الفقس أو نال في اسم الأم. ستُطبّق المعايير المحددة جميعاً.</p>
    <div id="advRows"></div>
    <div class="form"><div class="actions">
      <button type="button" class="btn small" id="advAdd">＋ معيار</button>
      <button type="button" class="btn primary" id="advRun">تنفيذ البحث</button>
    </div></div>`;
  const sh = openSheet("البحث المتقدم عن الحجل", body);
  const rowsEl = $("#advRows", body);
  const optHtml = options
    .map(([l, k]) => `<option value="${esc(k)}">${esc(l)}</option>`).join("");
  const addRow = () => {
    const r = document.createElement("div");
    r.className = "adv-row";
    r.innerHTML = `<select>${optHtml}</select><input placeholder="القيمة (كاملة أو جزء منها)">`;
    rowsEl.appendChild(r);
  };
  addRow(); addRow();
  $("#advAdd", body).onclick = addRow;

  $("#advRun", body).onclick = () => {
    const criteria = [];
    const used = new Set();
    for (const r of rowsEl.children) {
      const sel = $("select", r);
      const rawField = sel.value;
      const field = rawField.replace(/^rel:/, "");
      const related = rawField.startsWith("rel:");
      const label = sel.options[sel.selectedIndex].text;
      const value = U.cleanText(U.normalizeDigits($("input", r).value)) || "";
      if (!field && !value) continue;
      if (value && !field) { alert("اختر الحقل المقابل لكل قيمة مدخلة."); return; }
      if (field && !value) continue;
      if (used.has(label)) { alert("اختر حقلاً مختلفاً لكل معيار؛ لا تكرر الحقل نفسه."); return; }
      used.add(label);
      criteria.push([field, value.toLowerCase(), related]);
    }
    if (criteria.length < 2) {
      alert("أدخل معيارين على الأقل لإجراء البحث المتقدم.");
      return;
    }
    $("#searchInput").value = "";
    state.filter = { type: "adv", criteria };
    state.selected.clear();
    sh.close();
    renderPigeons();
  };
}

/* =====================================================================
   شجرة النسب
   ===================================================================== */
async function showPedigree(pid) {
  const p = await DB.getPigeon(pid);
  if (!p) return;
  const blob = await DB.getPhoto(pid);
  const url = blob ? URL.createObjectURL(blob) : null;

  const ringDisplay = U.formatRingDisplay(p.ring_number, p.hatch_date, p.ring_year) || "بدون حجل بعد";
  const hex = U.ringColorHex(p.ring_color || "");
  let expanded = U.hasGreatGrandparents(p);

  const body = document.createElement("div");
  const draw = () => {
    // الشجرة الموسّعة تضيف عموداً رابعاً (والدا كل جد/جدة) في أقصى اليمين
    const off = expanded ? 1 : 0;
    const box = (title, key, rows, col, fb = "---") =>
      `<div class="tbox" style="grid-column:${col};grid-row:${rows}"><h4>${title}</h4>${ancestorHtml(p, key, fb)}</div>`;
    const parent = (title, key, rows) =>
      `<div class="tbox" style="grid-column:${2 + off};grid-row:${rows}"><h4>${title}</h4>` +
      `<div style="font-weight:700;margin-top:6px">${ancestorHtml(p, key, "غير متوفر")}</div></div>`;
    const gp = (title, key, rows) => box(title, key, rows, 1 + off);
    const ggBoxes = expanded
      ? U.GG_SLOTS.map(([k, label], i) => box(label, k, `${i + 1} / span 1`, 1)).join("") : "";
    body.innerHTML = `
      <div class="tree-tools"><button type="button" class="btn small teal" id="treeExpand">${
        expanded ? "－ طيّ الشجرة" : "＋ توسيع الشجرة"}</button></div>
      <div class="tree-wrap"><div class="tree${expanded ? " x4" : ""}">
      ${ggBoxes}
      ${gp("جد الطير (من الأب - P.G-Father)", "p_paternal_gfather", "1 / span 2")}
      ${gp("جدة الطير (من الأب - P.G-Mother)", "p_paternal_gmother", "3 / span 2")}
      ${gp("جد الطير (من الأم - M.G-Father)", "m_maternal_gfather", "5 / span 2")}
      ${gp("جدة الطير (من الأم - M.G-Mother)", "m_maternal_gmother", "7 / span 2")}
      ${parent("الأب (Father)", "father_ring", "1 / span 4")}
      ${parent("الأم (Mother)", "mother_ring", "5 / span 4")}
      <div class="tbox cur">
        <div class="tree-photo">${url ? `<img src="${url}" alt="">` : "لا توجد صورة"}</div>
        <div class="tree-ring" style="background:${hex};color:${U.contrastFg(hex)}">${esc(ringDisplay)}</div>
        <p><b>الاسم:</b> ${esc(p.name || "-")}</p>
        <p><b>الجنس:</b> ${esc(p.gender || "-")} | <b>لون الريش:</b> ${esc(p.color || "-")}</p>
        <p><b>السلالة:</b> ${esc(p.strain || "-")}</p>
        <p><b>تاريخ الفقس:</b> ${bd(p.hatch_date || "-")}</p>
        <p><b>ملاحظات:</b> ${esc(p.notes || "-")}</p>
      </div></div></div>`;
    $("#treeExpand", body).onclick = () => { expanded = !expanded; draw(); };
  };
  draw();
  openSheet(`شجرة النسب - ${p.ring_number || p.name || ""}`, body, {
    onClose: () => { if (url) URL.revokeObjectURL(url); },
  });
}

/* =====================================================================
   شهادة النسب (PDF)
   ===================================================================== */
function blobToDataUri(blob) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(fr.error);
    fr.readAsDataURL(blob);
  });
}

async function printCertificates(ids = orderedSelectedIds()) {
  if (!ids.length) { alert("يرجى تحديد طير واحد على الأقل لطباعة شهادة النسب!"); return; }
  const b = busy("جارٍ إنشاء الشهادة…");
  try {
    const items = [];
    for (const id of ids) {
      const p = await DB.getPigeon(id);
      if (!p) continue;
      // صورة هذا الطير فقط، تُقرأ من سجله بمعرّفه
      const blob = await DB.getPhoto(id);
      items.push({ p, photoUri: blob ? await blobToDataUri(blob) : null });
    }
    if (!items.length) { alert("لم يتم العثور على بيانات الطيور المحددة."); return; }
    const { base64, count } = await buildCertificatesPdf(
      items, (i, n) => b.set(`جارٍ إنشاء الشهادة ${i} من ${n}…`));
    const filename = count === 1
      ? safeFilename(`Certificate_${U.formatRingDisplay(items[0].p.ring_number, items[0].p.hatch_date, items[0].p.ring_year) || "بدون_حجل"}.pdf`)
      : `Certificates_${count}_pigeons_${stamp()}.pdf`;
    b.done();
    await saveAndShare({
      filename, data: base64, isBase64: true, mime: "application/pdf",
      title: count === 1 ? "شهادة نسب" : `شهادات نسب (${count} طيور)`,
    });
  } catch (err) {
    alert("تعذّر إنشاء الشهادة: " + (err && err.message ? err.message : err));
  } finally {
    b.done();
  }
}

const stamp = () => {
  const d = new Date(), p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};

/* =====================================================================
   تصدير / استيراد CSV ونسخ احتياطي
   ===================================================================== */
async function exportCsv() {
  const rows = await DB.getPigeons();
  if (!rows.length) { alert("لا توجد بيانات للتصدير."); return; }
  const out = [U.CSV_EXPORT_HEADER, ...rows.map((p) => U.CSV_EXPORT_KEYS.map((k) => p[k] ?? ""))];
  try {
    await saveAndShare({
      filename: `pigeons_${stamp()}.csv`, data: U.toCsv(out),
      mime: "text/csv;charset=utf-8", bom: true, title: "تصدير الطيور CSV",
    });
  } catch (err) { alert("فشل التصدير: " + err); }
}

async function importCsv() {
  const file = await pickFile(".csv,text/csv,text/plain,*/*");
  if (!file) return;
  let allRows;
  try {
    const buf = await file.arrayBuffer();
    let text;
    try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
    catch { text = new TextDecoder("windows-1256").decode(buf); }
    allRows = U.parseCsv(text.replace(/^﻿/, ""));
  } catch (err) { alert("تعذّر قراءة الملف:\n" + err); return; }

  const { parsed, errors, fatal } = U.csvRowsToPigeons(allRows);
  if (fatal) { alert(fatal); return; }
  if (!parsed.length) {
    alert("لم يتم العثور على صفوف صالحة للاستيراد." +
      (errors.length ? "\n\n" + errors.slice(0, 10).join("\n") : ""));
    return;
  }
  if (!confirm(`سيتم استيراد ${parsed.length} صفاً إلى قاعدة البيانات.\n` +
    `صفوف تم تخطيها: ${errors.length}\n\nهل تريد المتابعة؟`)) return;
  try {
    await DB.addPigeons(parsed);
    await loadPigeons();
    toast(`تم استيراد ${parsed.length} صفاً`);
  } catch (err) { alert("فشل الاستيراد:\n" + err); }
}

async function backup() {
  const b = busy("جارٍ إنشاء النسخة الاحتياطية…");
  try {
    const data = await DB.exportAll();
    b.done();
    await saveAndShare({
      filename: `pigeons_backup_${stamp()}.json`,
      data: JSON.stringify(data), mime: "application/json",
      title: "نسخة احتياطية - إدارة الحمام",
    });
  } catch (err) { alert("فشل النسخ: " + err); }
  finally { b.done(); }
}

async function restore() {
  const file = await pickFile(".json,application/json,*/*");
  if (!file) return;
  let data;
  try {
    data = JSON.parse((await file.text()).replace(/^﻿/, ""));
    if (!data || !Array.isArray(data.pigeons)) throw new Error("ملف غير صالح");
  } catch (err) { alert("الملف ليس نسخة احتياطية صالحة:\n" + err); return; }
  if (!confirm(`سيتم استبدال كل البيانات الحالية بالنسخة الاحتياطية ` +
    `(${data.pigeons.length} طير، ${(data.treatments || []).length} علاج، ${(data.pairings || []).length} مقترح اقتران).\n\nهل تريد المتابعة؟`)) return;
  const b = busy("جارٍ استعادة البيانات…");
  try {
    await DB.replaceAll(data);
    await loadPigeons();
    await loadTreatments();
    await loadPairings();
    toast("تمت الاستعادة");
  } catch (err) { alert("فشلت الاستعادة:\n" + err); }
  finally { b.done(); }
}

/* =====================================================================
   قراءة CSV عامة (للعلاجات ومقترحات الاقتران)
   ===================================================================== */
async function readCsvRows(file) {
  const buf = await file.arrayBuffer();
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { text = new TextDecoder("windows-1256").decode(buf); }
  return U.parseCsv(text.replace(/^﻿/, ""));
}

async function importSimple({ convert, save, reload }) {
  const file = await pickFile(".csv,text/csv,text/plain,*/*");
  if (!file) return;
  let rows;
  try { rows = await readCsvRows(file); }
  catch (err) { alert("تعذّر قراءة الملف:\n" + err); return; }
  const { parsed, errors, fatal } = convert(rows);
  if (fatal) { alert(fatal); return; }
  if (!parsed.length) {
    alert("لم يتم العثور على صفوف صالحة للاستيراد." +
      (errors.length ? "\n\n" + errors.slice(0, 10).join("\n") : ""));
    return;
  }
  if (!confirm(`سيتم استيراد ${parsed.length} سجلاً.\nصفوف تم تخطيها: ${errors.length}\n\nهل تريد المتابعة؟`)) return;
  try {
    await save(parsed);
    await reload();
    toast(`تم استيراد ${parsed.length} سجل`);
  } catch (err) { alert("فشل الاستيراد:\n" + err); }
}

async function exportSimple({ rows, header, keys, filename, title, emptyMsg }) {
  if (!rows.length) { alert(emptyMsg); return; }
  const out = [header, ...rows.map((r) => keys.map((k) => r[k] ?? ""))];
  try {
    await saveAndShare({
      filename: `${filename}_${stamp()}.csv`, data: U.toCsv(out),
      mime: "text/csv;charset=utf-8", bom: true, title,
    });
  } catch (err) { alert("فشل التصدير: " + err); }
}

/* =====================================================================
   الطيور الخارجة (مباعة / مهداة / ميتة / مفقودة ...)
   ===================================================================== */
function outgoingRows() {
  const kw = U.normalizeDigits($("#outSearch").value.trim()).toLowerCase();
  return state.all.filter(isOut)
    .filter((p) => !kw || [p.ring_number, p.ring_year, p.name, p.gender, p.color, p.out_reason,
      p.out_date, p.notes].some((v) => String(v ?? "").toLowerCase().includes(kw)))
    .sort((a, b) => {
      const da = a.out_date || "", db = b.out_date || "";
      return da === db ? b.id - a.id : da < db ? 1 : -1; // الأحدث خروجاً أولاً
    });
}

const orderedSelectedOut = () =>
  outgoingRows().map((p) => p.id).filter((id) => state.selO.has(id));

function renderOutgoing() {
  const rows = outgoingRows();
  const total = state.all.filter(isOut).length;
  $("#outCount").textContent =
    `عدد الطيور الخارجة: ${rows.length}` + (rows.length !== total ? ` من ${total}` : "");
  const list = $("#outList");
  if (!rows.length) {
    list.innerHTML = `<div class="empty">${
      total ? "لا توجد نتائج مطابقة."
        : "لا توجد طيور خارجة. حدّد طيراً في «سجل الطيور» واضغط 🚪 نقل."}</div>`;
  } else {
    list.innerHTML = rows.map((p) => {
      const hex = U.ringColorHex(p.ring_color);
      const sel = state.selO.has(p.id) ? " selected" : "";
      const meta = [p.gender, p.color, p.strain].filter(Boolean).map(esc).join(" • ");
      const outLine = [p.out_reason ? `السبب: ${esc(p.out_reason)}` : "السبب: غير محدد",
        p.out_date ? `التاريخ: ${bd(p.out_date)}` : ""].filter(Boolean).join("  •  ");
      return `<article class="card${sel}" data-id="${p.id}">
        <span class="box"></span>
        <span class="swatch" style="background:${hex}"></span>
        <div class="info">
          <div class="l1"><b>${bd(p.ring_number || "[بدون حجل]")}</b>
            <span class="nm">${esc(p.name || "")}</span></div>
          ${meta ? `<div class="m">${meta}</div>` : ""}
          <div class="m out-info">🚪 ${outLine}</div>
          ${p.notes ? `<div class="m">📝 ${esc(p.notes)}</div>` : ""}
        </div>
        ${state.photoIds.has(p.id) ? '<span class="cam">📷</span>' : ""}
      </article>`;
    }).join("");
  }
  updateSelUI();
}

/* =====================================================================
   علاج، تطعيم، مكملات
   ===================================================================== */
async function loadTreatments() {
  state.treatments = await DB.getTreatments();
  state.selT.clear();
  renderTreatments();
}

function treatmentRows() {
  const kw = U.normalizeDigits($("#treatSearch").value.trim()).toLowerCase();
  return state.treatments
    .filter((t) => !kw || [t.title, t.target, t.given_date, t.next_date, t.notes]
      .some((v) => String(v ?? "").toLowerCase().includes(kw)))
    .sort((a, b) => {
      const da = a.next_date || "9999-99-99", db = b.next_date || "9999-99-99";
      return da < db ? -1 : da > db ? 1 : 0;
    });
}

function renderTreatments() {
  const list = $("#treatList");
  const rows = treatmentRows();
  if (!rows.length) {
    list.innerHTML = `<div class="empty">${
      state.treatments.length ? "لا توجد نتائج مطابقة."
        : "لا توجد سجلات. اضغط ＋ لإضافة علاج أو تطعيم أو مكمل."}</div>`;
    updateSelUI();
    return;
  }
  list.innerHTML = rows.map((t) => {
    const st = t.next_date ? U.courseStatus(t.given_date, t.next_date) : null;
    const dur = t.next_date ? U.courseDuration(t.given_date, t.next_date, t.dur_num, t.dur_unit) : null;
    const sel = state.selT.has(t.id) ? " selected" : "";
    return `<article class="card treat ${st ? st.cls : ""}${sel}" data-id="${t.id}">
      <span class="box"></span>
      <div class="info">
        <div class="l1"><b>${esc(t.title)}</b></div>
        ${t.target ? `<div class="m">المستهدف: ${esc(t.target)}</div>` : ""}
        <div class="m">البداية: ${bd(t.given_date)}${t.next_date ? `  ←  آخر يوم: ${bd(t.next_date)}` : ""}</div>
        ${dur ? `<div class="m">⏱ مدة العلاج: <b>${esc(U.countPhrase(dur.n, dur.unit))}</b></div>` : ""}
        ${t.notes ? `<div class="m">📝 ${esc(t.notes)}</div>` : ""}
      </div>
      ${st ? `<span class="status">${esc(st.text)}</span>` : ""}
    </article>`;
  }).join("");
  updateSelUI();
}

/** mode: add | edit | copy (النسخ يفتح نموذجاً مملوءاً لإنشاء سجل جديد). */
async function openTreatmentForm(tid = null, mode = tid ? "edit" : "add") {
  const rec = tid ? await DB.getTreatment(tid) : {};
  if (tid && !rec) return;
  const v = (k) => esc(rec[k] ?? "");
  const durUnit = rec.dur_unit || "يوم";
  const form = document.createElement("form");
  form.className = "form";
  form.autocomplete = "off";
  form.innerHTML = `
    <label class="lbl">اسم العلاج / التطعيم / المكمل</label>
    <input name="title" value="${v("title")}">
    <label class="lbl">المستهدف (مثلاً: كل اللوفت / عش رقم 3)</label>
    <input name="target" value="${v("target")}">
    <label class="lbl">تاريخ البداية / الجرعة</label>
    <input type="date" name="given_date" value="${v("given_date")}">
    <label class="lbl">مدة العلاج / الكورس (اختياري لاحتساب آخر يوم)</label>
    <div class="ring-row">
      <input type="number" name="dur_num" min="1" max="365" inputmode="numeric" style="width:90px" value="${v("dur_num")}">
      <select name="dur_unit">${["يوم", "أسبوع", "شهر"].map((u) =>
        `<option${u === durUnit ? " selected" : ""}>${u}</option>`).join("")}</select>
      <button type="button" class="btn small teal" id="durCalc">⏱️ احتساب آخر يوم</button>
    </div>
    <div class="hint">يُحتسب يوم البداية ضمن المدة: البداية 6 والمدة 3 أيام = آخر يوم 8.</div>
    <label class="lbl">آخر يوم بالعلاج / الجرعة القادمة</label>
    <input type="date" name="next_date" value="${v("next_date")}">
    <label class="lbl">ملاحظات</label>
    <textarea name="notes">${v("notes")}</textarea>
    <div class="actions">
      <button type="submit" class="btn primary">حفظ</button>
      ${mode === "edit" ? '<button type="button" class="btn danger" id="trDel">حذف</button>' : ""}
    </div>`;
  const sh = openSheet(
    { add: "إضافة علاج أو تطعيم أو مكمل", edit: "تعديل العلاج / التطعيم / المكمل",
      copy: "نسخ سجل (سجل جديد بنفس البيانات)" }[mode], form);

  $("#durCalc", form).onclick = () => {
    const start = form.elements.given_date.value.trim();
    if (!start || !U.validateDate(start)) {
      alert("أدخل تاريخ البداية أولاً بصيغة YYYY-MM-DD.");
      return;
    }
    const num = U.normalizeDigits(form.elements.dur_num.value).trim();
    if (!/^\d+$/.test(num) || Number(num) <= 0) {
      alert("أدخل عدداً صحيحاً موجباً للمدة (مثلاً 5 أيام أو 2 أسبوع).");
      return;
    }
    const end = U.courseEndDate(start, Number(num), form.elements.dur_unit.value);
    if (end) form.elements.next_date.value = end;
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {};
    for (const k of ["title", "target", "given_date", "next_date", "notes"]) {
      data[k] = U.cleanText(U.normalizeDigits(form.elements[k].value)) || "";
    }
    if (!data.title || !data.given_date) {
      alert("يجب إدخال اسم العلاج وتاريخ البداية على الأقل!");
      return;
    }
    data.given_date = U.normalizeDate(data.given_date);
    data.next_date = U.normalizeDate(data.next_date);
    // تُحفظ المدة المُدخلة فقط إن كانت ما تزال متوافقة مع آخر يوم
    const n = Number(U.normalizeDigits(form.elements.dur_num.value).trim());
    const unit = form.elements.dur_unit.value;
    if (Number.isInteger(n) && n >= 1 && data.next_date &&
        U.courseEndDate(data.given_date, n, unit) === data.next_date) {
      data.dur_num = n;
      data.dur_unit = unit;
    }
    if (mode === "edit") await DB.updateTreatment(tid, data);
    else await DB.addTreatment(data);
    sh.close();
    await loadTreatments();
    toast("تم الحفظ");
  });
  const del = $("#trDel", form);
  if (del) {
    del.onclick = async () => {
      if (!confirm("هل تريد حذف هذا السجل؟")) return;
      await DB.deleteTreatment(tid);
      sh.close();
      await loadTreatments();
    };
  }
}

const exportTreatmentsCsv = async () =>
  exportSimple({
    rows: await DB.getTreatments(), header: U.TREAT_CSV_HEADER, keys: U.TREAT_CSV_KEYS,
    filename: "treatments", title: "تصدير العلاج والتطعيم والمكملات",
    emptyMsg: "لا توجد بيانات علاجات أو مكملات للتصدير.",
  });

const importTreatmentsCsv = () =>
  importSimple({ convert: U.csvRowsToTreatments, save: DB.addTreatments, reload: loadTreatments });

/* =====================================================================
   مقترح اقران
   ===================================================================== */
async function loadPairings() {
  state.pairings = await DB.getPairings();
  state.selP.clear();
  renderPairings();
}

function pairingRows() {
  const kw = U.normalizeDigits($("#pairSearch").value.trim()).toLowerCase();
  // البحث يشمل اسم الطائر المرتبط برقم حجل الذكر أو الأنثى
  const matchedRings = new Set(
    kw ? state.all.filter((p) => p.ring_number &&
      String(p.name ?? "").toLowerCase().includes(kw)).map((p) => p.ring_number) : []);
  return state.pairings
    .filter((r) => !kw || [r.male_ring, r.female_ring, r.target_date, r.notes]
      .some((v) => String(v ?? "").toLowerCase().includes(kw)) ||
      matchedRings.has(r.male_ring) || matchedRings.has(r.female_ring))
    .sort((a, b) => b.id - a.id);
}

function renderPairings() {
  const list = $("#pairList");
  const rows = pairingRows();
  if (!rows.length) {
    list.innerHTML = `<div class="empty">${
      state.pairings.length ? "لا توجد نتائج مطابقة."
        : "لا توجد مقترحات اقتران. اضغط ＋ لإضافة مقترح."}</div>`;
    updateSelUI();
    return;
  }
  const nameOf = (ring) => {
    const p = state.all.find((x) => x.ring_number === ring);
    return p && p.name ? ` (${esc(p.name)})` : "";
  };
  list.innerHTML = rows.map((r) => `
    <article class="card pair${state.selP.has(r.id) ? " selected" : ""}" data-id="${r.id}">
      <span class="box"></span>
      <div class="info">
        <div class="l1"><b>♂ ${bd(r.male_ring)}</b><span class="nm">${nameOf(r.male_ring)}</span></div>
        <div class="l1"><b>♀ ${bd(r.female_ring)}</b><span class="nm">${nameOf(r.female_ring)}</span></div>
        ${r.target_date ? `<div class="m">التاريخ المستهدف: ${bd(r.target_date)}</div>` : ""}
        ${r.notes ? `<div class="m">📝 ${esc(r.notes)}</div>` : ""}
      </div>
    </article>`).join("");
  updateSelUI();
}

async function openPairingForm(pid = null, mode = pid ? "edit" : "add") {
  const rec = pid ? await DB.getPairing(pid) : {};
  if (pid && !rec) return;
  const v = (k) => esc(rec[k] ?? "");
  const form = document.createElement("form");
  form.className = "form";
  form.autocomplete = "off";
  form.innerHTML = `
    <label class="lbl">رقم حجل الذكر</label>
    <input name="male_ring" value="${v("male_ring")}">
    <label class="lbl">رقم حجل الأنثى</label>
    <input name="female_ring" value="${v("female_ring")}">
    <label class="lbl">التاريخ المستهدف</label>
    <input type="date" name="target_date" value="${v("target_date")}">
    <label class="lbl">ملاحظات</label>
    <input name="notes" value="${v("notes")}">
    <div class="actions">
      <button type="submit" class="btn primary">حفظ</button>
      ${mode === "edit" ? '<button type="button" class="btn danger" id="prDel">حذف</button>' : ""}
    </div>`;
  const sh = openSheet(
    { add: "إضافة مقترح اقتران", edit: "تعديل مقترح الاقتران",
      copy: "نسخ مقترح (سجل جديد بنفس البيانات)" }[mode], form);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = {};
    for (const k of ["male_ring", "female_ring", "target_date", "notes"]) {
      data[k] = U.cleanText(U.normalizeDigits(form.elements[k].value)) || "";
    }
    if (!data.male_ring || !data.female_ring) {
      alert("يجب إدخال رقم حجل الذكر والأنثى على الأقل!");
      return;
    }
    if (data.target_date && !U.validateDate(data.target_date)) {
      alert(`التاريخ المستهدف غير صحيح: '${data.target_date}'.\nاستخدم الصيغة YYYY-MM-DD.`);
      return;
    }
    data.target_date = U.normalizeDate(data.target_date);
    if (mode === "edit") await DB.updatePairing(pid, data);
    else await DB.addPairing(data);
    sh.close();
    await loadPairings();
    toast("تم الحفظ");
  });
  const del = $("#prDel", form);
  if (del) {
    del.onclick = async () => {
      if (!confirm("هل تريد حذف هذا المقترح؟")) return;
      await DB.deletePairing(pid);
      sh.close();
      await loadPairings();
    };
  }
}

const exportPairingsCsv = async () =>
  exportSimple({
    rows: await DB.getPairings(), header: U.PAIR_CSV_HEADER, keys: U.PAIR_CSV_KEYS,
    filename: "pairings", title: "تصدير مقترحات الاقتران",
    emptyMsg: "لا توجد مقترحات اقتران للتصدير.",
  });

const importPairingsCsv = () =>
  importSimple({ convert: U.csvRowsToPairings, save: DB.addPairings, reload: loadPairings });

/* =====================================================================
   ربط الأحداث
   ===================================================================== */
function setTab(tab) {
  state.tab = tab;
  $("#tab-pigeons").hidden = tab !== "pigeons";
  $("#tab-treatments").hidden = tab !== "treatments";
  $("#tab-pairings").hidden = tab !== "pairings";
  $("#tab-outgoing").hidden = tab !== "outgoing";
  document.querySelectorAll(".tabbar button").forEach((b) =>
    b.classList.toggle("active", b.dataset.tab === tab));
  updateSelUI();
}

function applyTheme(name) {
  document.documentElement.dataset.theme = name;
  $("#themeBtn").textContent = name === "dark" ? "☀️" : "🌙";
  try { localStorage.setItem("theme", name); } catch { /* ignore */ }
}

function selectedFirst(msgNone) {
  const ids = orderedSelectedIds();
  if (!ids.length) { alert(msgNone); return null; }
  return ids;
}

function init() {
  // السمة
  let theme = "light";
  try { theme = localStorage.getItem("theme") || "light"; } catch { /* ignore */ }
  applyTheme(theme);
  $("#themeBtn").onclick = () =>
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");

  // قوائم الاختيار
  $("#searchField").innerHTML = SEARCH_FIELDS
    .map(([l, k]) => `<option value="${k}">${l}</option>`).join("");
  $("#sortField").innerHTML = SORT_FIELDS
    .map(([l, k]) => `<option value="${k}">${l}</option>`).join("");

  // التبويبات
  document.querySelectorAll(".tabbar button").forEach((b) =>
    (b.onclick = () => setTab(b.dataset.tab)));

  $("#fab").onclick = () => {
    if (state.tab === "pigeons") openPigeonForm("add");
    else if (state.tab === "treatments") openTreatmentForm();
    else if (state.tab === "pairings") openPairingForm();
  };

  // البحث البسيط
  const doSearch = () => {
    const kw = $("#searchInput").value.trim();
    state.filter = kw ? { type: "basic", field: $("#searchField").value, keyword: kw } : null;
    state.selected.clear();
    renderPigeons();
  };
  $("#searchInput").addEventListener("input", doSearch);
  $("#searchField").addEventListener("change", doSearch);
  $("#advBtn").onclick = openAdvancedSearch;
  $("#filterClear").onclick = () => {
    state.filter = null;
    $("#searchInput").value = "";
    state.selected.clear();
    renderPigeons();
  };

  // الترتيب
  $("#sortField").onchange = (e) => { state.sort.key = e.target.value; renderPigeons(); };
  $("#sortDir").onclick = () => { state.sort.reverse = !state.sort.reverse; renderPigeons(); };

  // تحديد الكل
  $("#selAllBtn").onclick = () => {
    const rows = filteredRows();
    if (state.selected.size === rows.length) state.selected.clear();
    else rows.forEach((p) => state.selected.add(p.id));
    renderPigeons();
  };

  // قائمة المزيد
  $("#menuBtn").onclick = () =>
    openMenu("المزيد", [
      ["📤 تصدير CSV", exportCsv],
      ["📥 استيراد CSV", importCsv],
      ["💾 نسخة احتياطية (مع الصور)", backup],
      ["♻️ استعادة نسخة احتياطية", restore],
      ["🔄 تحديث", loadPigeons],
    ]);

  // قائمة الطيور
  $("#pigeonList").addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (card) toggleSelect(Number(card.dataset.id));
  });

  // ---- شريط الإجراءات (يتبدّل حسب التبويب) ----
  // مشترك للعلاج ومقترح الاقتران: تعديل (واحد) / نسخ (واحد يفتح نموذجاً، وأكثر يُنسخ مباشرة) / حذف
  async function listActions(act, { set, rows, form, getAll, addMany, delMany, reload }) {
    const ids = rows().map((r) => r.id).filter((id) => set.has(id));
    if (!ids.length) return;
    if (act === "edit") {
      if (ids.length > 1) { alert("يرجى تحديد سجل واحد فقط للتعديل في نفس الوقت."); return; }
      form(ids[0], "edit");
    } else if (act === "copy") {
      if (ids.length === 1) { form(ids[0], "copy"); return; }
      const recs = (await getAll()).filter((r) => set.has(r.id)).map(({ id, ...rest }) => rest);
      await addMany(recs);
      await reload();
      toast(`تم نسخ ${recs.length} سجل`);
    } else if (act === "del") {
      if (!confirm(`هل أنت متأكد من حذف السجلات المحددة (عددها: ${ids.length})؟`)) return;
      await delMany(ids);
      await reload();
      toast("تم الحذف");
    }
  }

  $("#selbar").addEventListener("click", async (e) => {
    const act = e.target.closest("button")?.dataset.act;
    if (!act) return;
    if (state.tab === "treatments") {
      return listActions(act, {
        set: state.selT, rows: treatmentRows, form: openTreatmentForm,
        getAll: DB.getTreatments, addMany: DB.addTreatments,
        delMany: DB.deleteTreatments, reload: loadTreatments,
      });
    }
    if (state.tab === "pairings") {
      return listActions(act, {
        set: state.selP, rows: pairingRows, form: openPairingForm,
        getAll: DB.getPairings, addMany: DB.addPairings,
        delMany: DB.deletePairings, reload: loadPairings,
      });
    }
    const outTab = state.tab === "outgoing";
    const ids = outTab ? orderedSelectedOut() : orderedSelectedIds();
    if (!ids.length) return;
    if (act === "edit") {
      if (ids.length > 1) { alert("يرجى تحديد طير واحد فقط للتعديل في نفس الوقت."); return; }
      openPigeonForm("edit", ids[0]);
    } else if (act === "copy") openPigeonForm("copy", ids[0]);
    else if (act === "tree") showPedigree(ids[0]);
    else if (act === "cert") printCertificates(ids);
    else if (act === "move") {
      if (!confirm(`نقل ${ids.length} طير إلى تبويب «الطيور الخارجة»؟\n` +
        "يمكنك هناك تحديد سبب الفقد وتعديل تاريخه، أو إرجاع الطير للسجل في أي وقت.")) return;
      await DB.patchPigeons(ids, { out: true, out_date: todayISO(), out_reason: "" });
      await loadPigeons();
      toast(`تم نقل ${ids.length} طير إلى الطيور الخارجة`);
    } else if (act === "back") {
      if (!confirm(`إرجاع ${ids.length} طير إلى «سجل الطيور»؟`)) return;
      await DB.patchPigeons(ids, { out: undefined, out_date: undefined, out_reason: undefined });
      await loadPigeons();
      toast(`تم إرجاع ${ids.length} طير إلى السجل`);
    } else if (act === "del") {
      if (!confirm(`هل أنت متأكد من حذف الطيور المحددة (عددها: ${ids.length})؟`)) return;
      await DB.deletePigeons(ids);
      await loadPigeons();
      toast("تم الحذف");
    }
  });

  // ---- العلاجات ----
  const bindSelectable = (listSel, set, render) => {
    $(listSel).addEventListener("click", (e) => {
      const card = e.target.closest(".card");
      if (!card) return;
      const id = Number(card.dataset.id);
      if (set.has(id)) set.delete(id); else set.add(id);
      card.classList.toggle("selected", set.has(id));
      updateSelUI();
    });
  };
  bindSelectable("#treatList", state.selT);
  $("#treatSearch").addEventListener("input", () => { state.selT.clear(); renderTreatments(); });
  $("#treatClear").onclick = () => { $("#treatSearch").value = ""; state.selT.clear(); renderTreatments(); };
  $("#treatSelAll").onclick = () => {
    const rows = treatmentRows();
    if (state.selT.size === rows.length) state.selT.clear();
    else rows.forEach((r) => state.selT.add(r.id));
    renderTreatments();
  };
  $("#treatExport").onclick = exportTreatmentsCsv;
  $("#treatImport").onclick = importTreatmentsCsv;

  // ---- مقترح اقران ----
  bindSelectable("#pairList", state.selP);
  $("#pairSearch").addEventListener("input", () => { state.selP.clear(); renderPairings(); });
  $("#pairClear").onclick = () => { $("#pairSearch").value = ""; state.selP.clear(); renderPairings(); };
  $("#pairSelAll").onclick = () => {
    const rows = pairingRows();
    if (state.selP.size === rows.length) state.selP.clear();
    else rows.forEach((r) => state.selP.add(r.id));
    renderPairings();
  };
  $("#pairExport").onclick = exportPairingsCsv;
  $("#pairImport").onclick = importPairingsCsv;

  // ---- الطيور الخارجة ----
  bindSelectable("#outList", state.selO);
  $("#outSearch").addEventListener("input", () => { state.selO.clear(); renderOutgoing(); });
  $("#outClear").onclick = () => { $("#outSearch").value = ""; state.selO.clear(); renderOutgoing(); };
  $("#outSelAll").onclick = () => {
    const rows = outgoingRows();
    if (state.selO.size === rows.length) state.selO.clear();
    else rows.forEach((r) => state.selO.add(r.id));
    renderOutgoing();
  };

  // زر الرجوع في أندرويد
  const AppPlugin = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (AppPlugin && AppPlugin.addListener) {
    AppPlugin.addListener("backButton", () => {
      if (sheets.length) sheets[sheets.length - 1].close();
      else if (currentSel().size) {
        currentSel().clear();
        if (state.tab === "pigeons") renderPigeons();
        else if (state.tab === "treatments") renderTreatments();
        else if (state.tab === "outgoing") renderOutgoing();
        else renderPairings();
      }
      else AppPlugin.exitApp();
    });
  }

  // منع حذف البيانات تلقائياً من النظام عند ضيق المساحة
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  setTab("pigeons");
  loadPigeons().then(loadPairings);
  loadTreatments();
}

init();
