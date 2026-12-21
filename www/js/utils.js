// منطق مساعد منقول من النسخة المكتبية (Python) كما هو قدر الإمكان.

export const RING_COLOR_PALETTE = [
  ["أزرق FCI", "#00A6CE"], ["أحمر فاتح FCI", "#F58AA5"],
  ["أخضر FCI", "#8CCF00"], ["أصفر FCI", "#F5D900"],
  ["أبيض FCI", "#FFFFFF"],
  ["أحمر", "#E53935"], ["أزرق", "#1565C0"], ["أخضر", "#168A45"],
  ["أصفر", "#FFEB3B"], ["أسود", "#111111"], ["برتقالي", "#F57C00"],
  ["بنفسجي", "#7B1FA2"], ["بني", "#795548"], ["رمادي", "#808080"],
  ["وردي", "#E91E63"], ["سماوي", "#00BCD4"], ["كحلي", "#001F5B"],
  ["أحمر داكن", "#8B0000"], ["أحمر قرميدي", "#B22222"],
  ["قرمزي", "#DC143C"], ["مرجاني", "#FF7F50"],
  ["وردي فاتح", "#FFB6C1"], ["وردي غامق", "#C2185B"],
  ["سلموني", "#FA8072"], ["خوخي", "#FFCBA4"],
  ["برتقالي محروق", "#CC5500"], ["مشمشي", "#FBCEB1"],
  ["ذهبي", "#D4AF37"], ["أصفر خردلي", "#D4A017"],
  ["ليموني", "#DFFF00"], ["عاجي", "#FFFFF0"],
  ["كريمي", "#FFFDD0"], ["بيج", "#F5F5DC"],
  ["زيتي", "#808000"], ["أخضر فاتح", "#90EE90"],
  ["أخضر داكن", "#1B5E20"], ["نعناعي", "#98FF98"],
  ["زمردي", "#50C878"], ["فيروزي", "#40E0D0"],
  ["تركوازي", "#30D5C8"], ["أخضر بحري", "#2E8B57"],
  ["أزرق فاتح", "#64B5F6"], ["أزرق سماوي", "#87CEEB"],
  ["أزرق ملكي", "#4169E1"], ["أزرق داكن", "#00008B"],
  ["نيلي", "#4B0082"], ["بنفسجي فاتح", "#D8BFD8"],
  ["لافندر", "#B57EDC"], ["أرجواني", "#9C27B0"],
  ["موف", "#E0B0FF"], ["خمري", "#800020"],
  ["بني فاتح", "#C4A484"], ["بني داكن", "#4E342E"],
  ["شوكولاتي", "#7B3F00"], ["نحاسي", "#B87333"],
  ["رمادي فاتح", "#D3D3D3"], ["رمادي داكن", "#4F4F4F"],
  ["فضي", "#C0C0C0"], ["فحمي", "#36454F"],
  ["ذهبي فاتح", "#E6BE8A"], ["برونزي", "#CD7F32"],
  ["شفاف/غير محدد", "#F4F4F4"],
];
export const RING_COLOR_HEX = Object.fromEntries(RING_COLOR_PALETTE);

export const FCI_RING_COLORS = [
  "أزرق FCI", "أحمر فاتح FCI", "أخضر FCI", "أصفر FCI", "أبيض FCI",
];
export const FCI_RING_COLOR_START_YEAR = 2026;
export const FCI_NEXT_YEAR_MONTHS = [10, 11, 12];
// الفقس المتوقع = تاريخ البيضة + 19 يوماً (إضافة/تعديل)، و + 18 يوماً عند النسخ
// (النسخ يُستعمل غالباً للبيضة الثانية في العش فتفقس قبل 18 يوماً من تاريخها).
export const HATCH_DAYS = 19;
export const HATCH_DAYS_COPY = 18;
export const GESTATION_DAYS = HATCH_DAYS; // للتوافق مع الاسم القديم

export function normalizeDigits(s) {
  if (!s) return s;
  return String(s)
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
}

export function cleanText(s) {
  if (!s) return s;
  return String(s)
    .replace(/[‏‎]/g, "")
    .replace(/ /g, " ")
    .trim();
}

export function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ---------- التواريخ (YYYY-MM-DD) ----------
export function parseISO(s) {
  if (!s) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(normalizeDigits(String(s)).trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) {
    return null;
  }
  return dt;
}

export function toISO(dt) {
  const p = (n, l = 2) => String(n).padStart(l, "0");
  return `${p(dt.getFullYear(), 4)}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}

export function validateDate(s) {
  if (!s) return true;
  return parseISO(s) !== null;
}

export function normalizeDate(s) {
  const dt = parseISO(s);
  return dt ? toISO(dt) : s;
}

export function daysUntil(dateStr, today = new Date()) {
  const d = parseISO(dateStr);
  if (!d) return null;
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((d - t0) / 86400000);
}

/** يضيف مدة (يوم/أسبوع/شهر) إلى تاريخ YYYY-MM-DD؛ يرجع null عند خطأ. */
export function addDurationToDate(dateStr, amount, unit) {
  const d = parseISO(dateStr);
  const n = Number(amount);
  if (!d || !Number.isInteger(n)) return null;
  if (unit === "يوم") d.setDate(d.getDate() + n);
  else if (unit === "أسبوع") d.setDate(d.getDate() + n * 7);
  else if (unit === "شهر") {
    const total = d.getMonth() + n;
    const year = d.getFullYear() + Math.floor(total / 12);
    const month = ((total % 12) + 12) % 12;
    const maxDay = new Date(year, month + 1, 0).getDate();
    return toISO(new Date(year, month, Math.min(d.getDate(), maxDay)));
  } else return null;
  return toISO(d);
}

/**
 * آخر يوم في العلاج مع احتساب يوم البداية ضمن المدة:
 * البداية 6 كانون الأول + 3 أيام => آخر يوم 8 كانون الأول.
 */
export function courseEndDate(startStr, amount, unit) {
  const raw = addDurationToDate(startStr, amount, unit);
  if (!raw || Number(amount) < 1) return null;
  const d = parseISO(raw);
  d.setDate(d.getDate() - 1);
  return toISO(d);
}

/** عبارة عددية عربية: يوم واحد، يومين، 3 أيام، 11 يوماً (ونفس الشيء للأسبوع والشهر). */
export function countPhrase(n, unit) {
  const forms = {
    "يوم": ["يوم واحد", "يومين", "أيام", "يوماً"],
    "أسبوع": ["أسبوع واحد", "أسبوعين", "أسابيع", "أسبوعاً"],
    "شهر": ["شهر واحد", "شهرين", "أشهر", "شهراً"],
  }[unit];
  if (!forms) return `${n}`;
  if (n === 1) return forms[0];
  if (n === 2) return forms[1];
  return n <= 10 ? `${n} ${forms[2]}` : `${n} ${forms[3]}`;
}

/**
 * مدة العلاج للعرض: تُستعمل القيمة المحفوظة إن كانت ما تزال متوافقة مع التاريخين،
 * وإلا تُستنتج من الفرق (أسابيع إن كانت من مضاعفات 7 وإلا أياماً). يرجع null عند خطأ.
 */
export function courseDuration(startStr, endStr, savedNum, savedUnit) {
  const s = parseISO(startStr), e = parseISO(endStr);
  if (!s || !e || e < s) return null;
  const n = Number(savedNum);
  if (savedUnit && Number.isInteger(n) && n >= 1 &&
      courseEndDate(startStr, n, savedUnit) === normalizeDate(endStr)) {
    return { n, unit: savedUnit };
  }
  const days = Math.round((e - s) / 86400000) + 1;
  return days >= 7 && days % 7 === 0
    ? { n: days / 7, unit: "أسبوع" } : { n: days, unit: "يوم" };
}

/**
 * حالة العلاج بالنسبة لليوم: نص العد التنازلي + صنف اللون.
 * اليوم الأخير يُحتسب ضمن المتبقي (متبقي يوم واحد = آخر يوم اليوم).
 */
export function courseStatus(startStr, endStr, today = new Date()) {
  const d = daysUntil(endStr, today);        // الأيام حتى آخر يوم
  if (d === null) return null;
  const toStart = startStr ? daysUntil(startStr, today) : null;
  if (toStart !== null && toStart > 0) {
    return { text: `يبدأ بعد ${countPhrase(toStart, "يوم")}`, cls: "ok" };
  }
  if (d < 0) return { text: `انتهى منذ ${countPhrase(-d, "يوم")}`, cls: "overdue" };
  if (d === 0) return { text: "آخر يوم اليوم", cls: "soon" };
  return { text: `متبقي ${countPhrase(d + 1, "يوم")}`, cls: d <= 7 ? "soon" : "ok" };
}

export function expectedHatchDate(eggDateStr, days = HATCH_DAYS) {
  const d = parseISO(eggDateStr);
  if (!d) return null;
  d.setDate(d.getDate() + days);
  return toISO(d);
}

/** الأيام المتبقية للفقس (> 0) أو null إن لم يعد التاريخ مستقبلياً (يوم الفقس نفسه = null). */
export function hatchCountdown(hatchStr, today = new Date()) {
  const d = daysUntil(hatchStr, today);
  return d !== null && d > 0 ? d : null;
}

/**
 * عمر الطير بالأيام منذ الفقس، ويُرجع null بعد إكماله شهراً كاملاً
 * (أو قبل الفقس / عند تاريخ غير صالح). مثال: فقس 21-11 يظهر حتى 20-12 ويختفي في 21-12.
 */
export function birdAgeDays(hatchStr, today = new Date()) {
  const d = daysUntil(hatchStr, today);
  if (d === null || d > 0) return null;
  const monthEnd = addDurationToDate(hatchStr, 1, "شهر");
  if (!monthEnd || daysUntil(monthEnd, today) <= 0) return null;
  return 0 - d;
}

export function ageText(days) {
  return days === 0 ? "فقس اليوم" : `العمر: ${countPhrase(days, "يوم")}`;
}

// ---------- سنة الحجل ----------
/** سنة من 4 أرقام (1900–2200) أو null. تقبل الأرقام العربية. */
export function parseRingYear(s) {
  if (s === null || s === undefined) return null;
  const t = normalizeDigits(String(s)).trim();
  if (!/^\d{4}$/.test(t)) return null;
  const y = parseInt(t, 10);
  return y >= 1900 && y <= 2200 ? y : null;
}

// ---------- ألوان الحجل ----------
export function effectiveRingYear(year, month = null) {
  if (month !== null && FCI_NEXT_YEAR_MONTHS.includes(month)) return year + 1;
  return year;
}

function colorByYearIndex(effYear) {
  const n = FCI_RING_COLORS.length;
  const idx = (((effYear - FCI_RING_COLOR_START_YEAR) % n) + n) % n;
  return FCI_RING_COLORS[idx];
}

export function fciRingColorForDate(dateObj = new Date()) {
  const eff = effectiveRingYear(dateObj.getFullYear(), dateObj.getMonth() + 1);
  return colorByYearIndex(eff);
}

export function fciRingColorForYear(year) {
  return colorByYearIndex(year || new Date().getFullYear());
}

export function ringColorHex(name) {
  if (name === "أبيض") return "#FFFFFF"; // توافق مع بيانات النسخة القديمة
  return RING_COLOR_HEX[name] || "#FFFFFF";
}

export function contrastFg(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#000000";
  const r = parseInt(m[1].slice(0, 2), 16);
  const g = parseInt(m[1].slice(2, 4), 16);
  const b = parseInt(m[1].slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.55 ? "#000000" : "#FFFFFF";
}

export function ringColorForHatchDate(hatchStr) {
  const d = parseISO(hatchStr);
  return d ? fciRingColorForDate(d) : null;
}

export function yearFromRing(ringValue) {
  if (!ringValue) return null;
  const s = normalizeDigits(String(ringValue)).trim();
  const matches = [...s.matchAll(/(?<!\d)(\d{4})(?!\d)/g)];
  if (!matches.length) return null;
  const year = parseInt(matches[matches.length - 1][1], 10);
  return year >= 1900 && year <= 2200 ? year : null;
}

export function ringColorForAncestorRing(ringValue) {
  const y = yearFromRing(ringValue);
  return y === null ? null : fciRingColorForYear(y);
}

/**
 * سنة الحجل المعروضة: السنة المُدخلة يدوياً إن وُجدت، وإلا من تاريخ الفقس
 * مع إزاحة آخر 3 أشهر (تشرين الثاني 2023 => 2024). يرجع null إن لم توجد.
 */
export function ringYearFor(ringYear, hatchDate) {
  const manual = parseRingYear(ringYear);
  if (manual !== null) return manual;
  const d = parseISO(hatchDate);
  return d ? effectiveRingYear(d.getFullYear(), d.getMonth() + 1) : null;
}

/** لون الحجل المتوقع: حسب السنة المُدخلة إن وُجدت وإلا حسب تاريخ الفقس؛ null إن لم يوجد أيّ منهما. */
export function ringColorForPigeon(ringYear, hatchDate) {
  const y = parseRingYear(ringYear);
  if (y !== null) return fciRingColorForYear(y);
  return ringColorForHatchDate(hatchDate);
}

export function formatRingDisplay(ringNumber, hatchDate, ringYear = "") {
  const ring = String(ringNumber || "").trim();
  if (!ring) return "";
  const y = ringYearFor(ringYear, hatchDate);
  return y !== null ? `${ring}-${y}` : ring;
}

/** لون حجل الجد/الأب تلقائياً: من السنة المُدخلة، وإلا من سنة داخل نص الحجل نفسه؛ null إن لم يوجد. */
export function ancestorAutoColor(ringValue, yearValue) {
  const y = parseRingYear(yearValue);
  if (y !== null) return fciRingColorForYear(y);
  return ringColorForAncestorRing(ringValue);
}

// ---------- الأجداد وأجداد الأجداد ----------
// لكل خانة نسب ثلاث قيم: رقم الحجل (المفتاح نفسه)، <المفتاح>_year، <المفتاح>_color
export const ANCESTOR_SLOTS = [
  ["father_ring", "رقم حجل الأب"],
  ["mother_ring", "رقم حجل الأم"],
  ["p_paternal_gfather", "جد الطير (من الأب - Paternal G-Father)"],
  ["p_paternal_gmother", "جدة الطير (من الأب - Paternal G-Mother)"],
  ["m_maternal_gfather", "جد الطير (من الأم - Maternal G-Father)"],
  ["m_maternal_gmother", "جدة الطير (من الأم - Maternal G-Mother)"],
];

// الجيل الرابع (أبوا الأجداد) يُدخَل بعد الضغط على زر «+»
export const GG_SLOTS = [
  ["gg_pgf_f", "والد جد الطير (من الأب)"],
  ["gg_pgf_m", "والدة جد الطير (من الأب)"],
  ["gg_pgm_f", "والد جدة الطير (من الأب)"],
  ["gg_pgm_m", "والدة جدة الطير (من الأب)"],
  ["gg_mgf_f", "والد جد الطير (من الأم)"],
  ["gg_mgf_m", "والدة جد الطير (من الأم)"],
  ["gg_mgm_f", "والد جدة الطير (من الأم)"],
  ["gg_mgm_m", "والدة جدة الطير (من الأم)"],
];
export const GG_KEYS = GG_SLOTS.map(([k]) => k);
export const ALL_ANCESTOR_KEYS = [...ANCESTOR_SLOTS.map(([k]) => k), ...GG_KEYS];

export function hasGreatGrandparents(p) {
  return GG_KEYS.some((k) => String((p && p[k]) || "").trim());
}

// ---------- CSV ----------
export function parseCsv(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delim =
    (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length
      ? ";" : ",";
  const rows = [];
  let row = [], cur = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false;
      } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cur); cur = "";
      rows.push(row); row = [];
    } else cur += c;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

export function toCsv(rows) {
  const q = (v) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return rows.map((r) => r.map(q).join(",")).join("\r\n") + "\r\n";
}

export const CSV_COL_MAP = {
  "رقم الحجل": "ring_number", ring_number: "ring_number", ring: "ring_number",
  "لون الحجل": "ring_color", ring_color: "ring_color",
  "الاسم": "name", name: "name",
  "الجنس": "gender", gender: "gender",
  "اللون": "color", "لون الريش": "color", color: "color",
  "السلالة": "strain", strain: "strain",
  "تاريخ البيضة": "egg_date", egg_date: "egg_date",
  "تاريخ وضع البيضة": "egg_date",
  "تاريخ الفقس": "hatch_date", hatch_date: "hatch_date",
  "الأب": "father_ring", father_ring: "father_ring",
  "الأم": "mother_ring", mother_ring: "mother_ring",
  "جد الأب": "p_paternal_gfather", "جد الطير (من الأب)": "p_paternal_gfather",
  p_paternal_gfather: "p_paternal_gfather",
  "جدة الأب": "p_paternal_gmother", "جدة الطير (من الأب)": "p_paternal_gmother",
  p_paternal_gmother: "p_paternal_gmother",
  "جد الأم": "m_maternal_gfather", "جد الطير (من الأم)": "m_maternal_gfather",
  m_maternal_gfather: "m_maternal_gfather",
  "جدة الأم": "m_maternal_gmother", "جدة الطير (من الأم)": "m_maternal_gmother",
  m_maternal_gmother: "m_maternal_gmother",
  "الملاحظات": "notes", notes: "notes",
  "رقم العش / القفص": "nest_box", "رقم العش": "nest_box", nest_box: "nest_box",
  "نتيجة السباق / الإنجازات": "race_results", "نتيجة السباق": "race_results",
  race_results: "race_results",
  "اسم المربي / اللوفت": "loft_name", "اسم المربي": "loft_name",
  loft_name: "loft_name",
  "سنة الحجل": "ring_year", "سنة الولادة": "ring_year", ring_year: "ring_year",
  "سبب الفقد": "out_reason", out_reason: "out_reason",
  "تاريخ الفقد": "out_date", out_date: "out_date",
};

export const PIGEON_KEYS = [
  "ring_number", "ring_year", "ring_color", "name", "gender", "color", "strain",
  "egg_date", "hatch_date", "father_ring", "mother_ring",
  "p_paternal_gfather", "p_paternal_gmother",
  "m_maternal_gfather", "m_maternal_gmother", "notes",
  "nest_box", "race_results", "loft_name",
];

export const CSV_EXPORT_HEADER = [
  "ID", "رقم الحجل", "لون الحجل", "الاسم", "الجنس", "لون الريش", "السلالة",
  "تاريخ البيضة", "تاريخ الفقس", "الأب", "الأم", "الملاحظات",
  "رقم العش / القفص", "نتيجة السباق / الإنجازات", "اسم المربي / اللوفت",
  "سنة الحجل", "سبب الفقد", "تاريخ الفقد",
];

export const CSV_EXPORT_KEYS = [
  "id", "ring_number", "ring_color", "name", "gender", "color", "strain",
  "egg_date", "hatch_date", "father_ring", "mother_ring", "notes",
  "nest_box", "race_results", "loft_name",
  "ring_year", "out_reason", "out_date",
];

/** يحوّل صفوف CSV إلى سجلات. يرجع {parsed, errors, fatal}. */
export function csvRowsToPigeons(allRows) {
  if (!allRows.length) return { parsed: [], errors: [], fatal: "الملف فارغ." };
  const header = allRows[0].map((h) => h.replace(/^﻿/, "").trim());
  const mapped = header.map((h) => CSV_COL_MAP[h]);
  if (!mapped.includes("ring_number") && !mapped.includes("name")) {
    return {
      parsed: [], errors: [],
      fatal: "الملف لا يحتوي على عمود 'رقم الحجل' أو 'الاسم'.\n" +
        "تأكد من وجود رؤوس أعمدة صحيحة (استخدم ملف تصدير كقالب).",
    };
  }
  const parsed = [], errors = [];
  allRows.slice(1).forEach((row, i) => {
    const line = i + 2;
    if (!row.some((c) => String(c).trim())) return;
    const item = Object.fromEntries(
      [...PIGEON_KEYS, "out_reason", "out_date"].map((k) => [k, ""]));
    header.forEach((h, ci) => {
      const field = CSV_COL_MAP[h];
      if (field && ci < row.length) {
        item[field] = cleanText(normalizeDigits(row[ci])) || "";
      }
    });
    if (item.ring_year && parseRingYear(item.ring_year) === null) {
      errors.push(`صف ${line}: سنة الحجل غير صحيحة (4 أرقام) — تم تخطيه`);
      return;
    }
    if (!item.ring_color) {
      item.ring_color =
        ringColorForPigeon(item.ring_year, item.hatch_date) || fciRingColorForDate();
    }
    if (["egg_date", "hatch_date", "out_date"].some((k) => item[k] && !validateDate(item[k]))) {
      errors.push(`صف ${line}: تاريخ غير صحيح — تم تخطيه`);
      return;
    }
    item.egg_date = normalizeDate(item.egg_date);
    item.hatch_date = normalizeDate(item.hatch_date);
    item.out_date = normalizeDate(item.out_date);
    if (!item.ring_number && !item.name) {
      errors.push(`صف ${line}: لا رقم حجل ولا اسم — تم تخطيه`);
      return;
    }
    // وجود سبب/تاريخ فقد يعني أن الطير ضمن «الطيور الخارجة»
    if (item.out_reason || item.out_date) item.out = true;
    else { delete item.out_reason; delete item.out_date; }
    parsed.push(item);
  });
  return { parsed, errors, fatal: null };
}

// ---------- العلاجات ----------
export const TREAT_CSV_HEADER = [
  "ID", "اسم العلاج / التطعيم / المكمل", "المستهدف (اللوفت / عش)",
  "تاريخ البداية", "آخر يوم / الجرعة القادمة", "ملاحظات",
];
export const TREAT_CSV_KEYS = ["id", "title", "target", "given_date", "next_date", "notes"];

const TREAT_CSV_MAP = {
  "اسم العلاج / التطعيم / المكمل": "title", "اسم العلاج / التطعيم": "title",
  "اسم العلاج": "title", "العلاج": "title", title: "title",
  "المستهدف (اللوفت / عش)": "target", "المستهدف": "target", target: "target",
  "تاريخ البداية": "given_date", "تاريخ الجرعة": "given_date",
  "تاريخ إعطاء الجرعة": "given_date", given_date: "given_date",
  "آخر يوم / الجرعة القادمة": "next_date", "تاريخ الجرعة القادمة": "next_date",
  "التاريخ القادم": "next_date", "آخر يوم": "next_date", next_date: "next_date",
  "ملاحظات": "notes", notes: "notes",
  ID: null, id: null,
};

// ---------- مقترح اقران ----------
export const PAIR_CSV_HEADER = [
  "ID", "رقم حجل الذكر", "رقم حجل الأنثى", "التاريخ المستهدف", "ملاحظات",
];
export const PAIR_CSV_KEYS = ["id", "male_ring", "female_ring", "target_date", "notes"];

const PAIR_CSV_MAP = {
  "رقم حجل الذكر": "male_ring", male_ring: "male_ring",
  "رقم حجل الأنثى": "female_ring", female_ring: "female_ring",
  "التاريخ المستهدف": "target_date", target_date: "target_date",
  "ملاحظات": "notes", notes: "notes",
  ID: null, id: null,
};

function simpleCsvImport(allRows, map, fields, required, dateKeys, fatalMsg, skipMsg) {
  if (!allRows.length) return { parsed: [], errors: [], fatal: "الملف فارغ." };
  const header = allRows[0].map((h) => h.replace(/^\uFEFF/, "").trim());
  const mapped = header.map((h) => map[h]);
  if (!required.every((r) => mapped.includes(r))) {
    return { parsed: [], errors: [], fatal: fatalMsg };
  }
  const parsed = [], errors = [];
  allRows.slice(1).forEach((row, i) => {
    const line = i + 2;
    if (!row.some((c) => String(c).trim())) return;
    const item = Object.fromEntries(fields.map((k) => [k, ""]));
    header.forEach((h, ci) => {
      const f = map[h];
      if (f && ci < row.length) item[f] = cleanText(normalizeDigits(row[ci])) || "";
    });
    if (!required.every((r) => item[r])) {
      errors.push(`صف ${line}: ${skipMsg} — تم تخطيه`);
      return;
    }
    if (dateKeys.some((k) => item[k] && !validateDate(item[k]))) {
      errors.push(`صف ${line}: صيغة تاريخ غير صحيحة — تم تخطيه`);
      return;
    }
    dateKeys.forEach((k) => { item[k] = normalizeDate(item[k]); });
    parsed.push(item);
  });
  return { parsed, errors, fatal: null };
}

export const csvRowsToTreatments = (rows) => simpleCsvImport(
  rows, TREAT_CSV_MAP, ["title", "target", "given_date", "next_date", "notes"],
  ["title", "given_date"], ["given_date", "next_date"],
  "يجب أن يحتوي ملف CSV على عمود 'اسم العلاج' وعمود 'تاريخ البداية / الجرعة'.",
  "ينقصه اسم العلاج أو تاريخ البداية");

export const csvRowsToPairings = (rows) => simpleCsvImport(
  rows, PAIR_CSV_MAP, ["male_ring", "female_ring", "target_date", "notes"],
  ["male_ring", "female_ring"], ["target_date"],
  "يجب أن يحتوي ملف CSV على عمود 'رقم حجل الذكر' وعمود 'رقم حجل الأنثى'.",
  "ينقصه رقم حجل الذكر أو الأنثى");
