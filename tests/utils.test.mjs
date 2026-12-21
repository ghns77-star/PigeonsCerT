import assert from "node:assert/strict";
import * as U from "../www/js/utils.js";

const d = (s) => U.parseISO(s);

// ألوان الحجل (آخر 3 أشهر تُحسب للسنة التالية)
assert.equal(U.fciRingColorForDate(d("2026-05-01")), "أزرق FCI");
assert.equal(U.fciRingColorForDate(d("2026-09-30")), "أزرق FCI");
assert.equal(U.fciRingColorForDate(d("2026-10-01")), "أحمر فاتح FCI");
assert.equal(U.fciRingColorForDate(d("2027-01-15")), "أحمر فاتح FCI");
assert.equal(U.fciRingColorForDate(d("2030-03-01")), "أبيض FCI");
assert.equal(U.fciRingColorForDate(d("2031-03-01")), "أزرق FCI");
assert.equal(U.fciRingColorForYear(2025), "أبيض FCI"); // قبل سنة البداية
assert.equal(U.ringColorForHatchDate("2026-12-31"), "أحمر فاتح FCI");
assert.equal(U.ringColorForHatchDate("bad"), null);

// التواريخ
assert.equal(U.expectedHatchDate("2026-01-20"), "2026-02-08");               // +19 يوماً
assert.equal(U.expectedHatchDate("2026-02-20"), "2026-03-11");
assert.equal(U.expectedHatchDate("2026-01-20", U.HATCH_DAYS_COPY), "2026-02-07"); // +18 عند النسخ
assert.equal(U.validateDate("2026-02-30"), false);
assert.equal(U.validateDate(""), true);
assert.equal(U.normalizeDate("2026-5-1"), "2026-05-01");
assert.equal(U.daysUntil("2026-11-10", new Date(2026, 10, 8)), 2);
assert.equal(U.daysUntil("2026-11-01", new Date(2026, 10, 8)), -7);

// أرقام عربية / حجل
assert.equal(U.normalizeDigits("٢٠٢٦-۰۵"), "2026-05");
assert.equal(U.yearFromRing("1234-2027"), 2027);
assert.equal(U.yearFromRing("1234/2027"), 2027);
assert.equal(U.yearFromRing("12345"), null);
assert.equal(U.ringColorForAncestorRing("55-2027"), "أحمر فاتح FCI");
assert.equal(U.formatRingDisplay("77", "2026-04-02"), "77-2026");
assert.equal(U.formatRingDisplay("77", ""), "77");
assert.equal(U.formatRingDisplay("", "2026-04-02"), "");
assert.equal(U.contrastFg("#FFFFFF"), "#000000");
assert.equal(U.contrastFg("#111111"), "#FFFFFF");
assert.equal(U.ringColorHex("أبيض"), "#FFFFFF");

// CSV: ذهاب وإياب مع فواصل وأسطر داخل الحقول
const rows = [["a", "b,c", 'd"e'], ["x\ny", "", "z"]];
assert.deepEqual(U.parseCsv(U.toCsv(rows)), rows);
assert.deepEqual(U.parseCsv("a;b\r\n1;2\r\n"), [["a", "b"], ["1", "2"]]);

// استيراد CSV
const csv = U.parseCsv(
  "رقم الحجل,الاسم,تاريخ الفقس,تاريخ البيضة\n" +
  "١٢٣,نجم,2026-05-02,\n" +      // أرقام عربية
  ",,,\n" +                        // صف فارغ
  "9,سيئ,2026-13-01,\n" +          // تاريخ غير صحيح
  ",,2026-01-01,\n");              // لا حجل ولا اسم
const r = U.csvRowsToPigeons(csv);
assert.equal(r.fatal, null);
assert.equal(r.parsed.length, 1);
assert.equal(r.parsed[0].ring_number, "123");
assert.equal(r.parsed[0].ring_color, "أزرق FCI");
assert.equal(r.errors.length, 2);
assert.ok(U.csvRowsToPigeons([["x", "y"]]).fatal);
assert.ok(U.csvRowsToPigeons([]).fatal);

// احتساب مدة العلاج
assert.equal(U.addDurationToDate("2026-11-08", 5, "يوم"), "2026-11-13");
assert.equal(U.addDurationToDate("2026-11-08", 2, "أسبوع"), "2026-11-22");
assert.equal(U.addDurationToDate("2026-01-31", 1, "شهر"), "2026-02-28");   // لا يتجاوز آخر الشهر
assert.equal(U.addDurationToDate("2028-01-31", 1, "شهر"), "2028-02-29");   // سنة كبيسة
assert.equal(U.addDurationToDate("2026-11-30", 3, "شهر"), "2027-02-28");   // عبور السنة
assert.equal(U.addDurationToDate("2026-12-15", 12, "شهر"), "2027-12-15");
assert.equal(U.addDurationToDate("bad", 1, "يوم"), null);
assert.equal(U.addDurationToDate("2026-01-01", 1, "سنة"), null);

// استيراد العلاجات
let tr = U.csvRowsToTreatments(U.parseCsv(
  "اسم العلاج / التطعيم / المكمل,تاريخ البداية,آخر يوم / الجرعة القادمة,المستهدف\n" +
  "فيتامين,٢٠٢٦-١١-٠١,2026-11-10,كل اللوفت\n" +
  ",2026-11-01,,\n" +                 // بلا عنوان
  "س,2026-02-30,,\n"));               // تاريخ خاطئ
assert.equal(tr.fatal, null);
assert.equal(tr.parsed.length, 1);
assert.equal(tr.parsed[0].given_date, "2026-11-01");
assert.equal(tr.parsed[0].target, "كل اللوفت");
assert.equal(tr.errors.length, 2);
assert.ok(U.csvRowsToTreatments(U.parseCsv("a,b\n1,2")).fatal);
// رؤوس التصدير تُستورد مرة أخرى كما هي
const trRound = U.csvRowsToTreatments(U.parseCsv(U.toCsv([U.TREAT_CSV_HEADER, [1, "ت", "ع", "2026-01-01", "", "ن"]])));
assert.equal(trRound.parsed[0].title, "ت");

// استيراد مقترحات الاقتران
let pr = U.csvRowsToPairings(U.parseCsv(
  "رقم حجل الذكر,رقم حجل الأنثى,التاريخ المستهدف,ملاحظات\n" +
  "١١,22,2026-12-01,جيد\n" +
  "33,,,\n" +                          // ينقص الأنثى
  "44,55,بلا,\n"));                    // تاريخ خاطئ
assert.equal(pr.parsed.length, 1);
assert.equal(pr.parsed[0].male_ring, "11");
assert.equal(pr.errors.length, 2);
assert.ok(U.csvRowsToPairings(U.parseCsv("x,y\n1,2")).fatal);
const prRound = U.csvRowsToPairings(U.parseCsv(U.toCsv([U.PAIR_CSV_HEADER, [1, "7", "8", "", ""]])));
assert.equal(prRound.parsed.length, 1);

// استيراد الطيور بمسميات الأجداد الجديدة
const pg = U.csvRowsToPigeons(U.parseCsv("رقم الحجل,جد الطير (من الأب),جدة الطير (من الأم)\n1,A,B"));
assert.equal(pg.parsed[0].p_paternal_gfather, "A");
assert.equal(pg.parsed[0].m_maternal_gmother, "B");

// آخر يوم يشمل يوم البداية (6 كانون الأول + 3 أيام = 8)
assert.equal(U.courseEndDate("2026-12-06", 3, "يوم"), "2026-12-08");
assert.equal(U.courseEndDate("2026-12-06", 1, "يوم"), "2026-12-06");
assert.equal(U.courseEndDate("2026-12-06", 2, "أسبوع"), "2026-12-19");
assert.equal(U.courseEndDate("2026-12-06", 1, "شهر"), "2027-01-05");
assert.equal(U.courseEndDate("2026-12-30", 5, "يوم"), "2027-01-03");
assert.equal(U.courseEndDate("2026-12-06", 0, "يوم"), null);
assert.equal(U.courseEndDate("bad", 3, "يوم"), null);

// عبارات المدة
assert.equal(U.countPhrase(1, "يوم"), "يوم واحد");
assert.equal(U.countPhrase(2, "يوم"), "يومين");
assert.equal(U.countPhrase(3, "يوم"), "3 أيام");
assert.equal(U.countPhrase(10, "يوم"), "10 أيام");
assert.equal(U.countPhrase(11, "يوم"), "11 يوماً");
assert.equal(U.countPhrase(2, "أسبوع"), "أسبوعين");
assert.equal(U.countPhrase(3, "أسبوع"), "3 أسابيع");
assert.equal(U.countPhrase(1, "شهر"), "شهر واحد");
assert.equal(U.countPhrase(6, "شهر"), "6 أشهر");

// استنتاج المدة وعرضها
assert.deepEqual(U.courseDuration("2026-12-06", "2026-12-08"), { n: 3, unit: "يوم" });
assert.deepEqual(U.courseDuration("2026-12-06", "2026-12-19"), { n: 2, unit: "أسبوع" });
assert.deepEqual(U.courseDuration("2026-12-06", "2027-01-05", 1, "شهر"), { n: 1, unit: "شهر" }); // المحفوظة
assert.deepEqual(U.courseDuration("2026-12-06", "2026-12-10", 1, "شهر"), { n: 5, unit: "يوم" }); // لم تعد متوافقة
assert.equal(U.courseDuration("2026-12-06", "2026-12-01"), null);
assert.equal(U.courseDuration("", "2026-12-01"), null);

// العد التنازلي (اليوم الأخير يُحتسب ضمن المتبقي)
const day = (y, m, d) => new Date(y, m - 1, d);
let st = U.courseStatus("2026-12-06", "2026-12-08", day(2026, 12, 6));
assert.deepEqual(st, { text: "متبقي 3 أيام", cls: "soon" });
st = U.courseStatus("2026-12-06", "2026-12-08", day(2026, 12, 7)); assert.equal(st.text, "متبقي يومين");
st = U.courseStatus("2026-12-06", "2026-12-08", day(2026, 12, 8)); assert.equal(st.text, "آخر يوم اليوم");
st = U.courseStatus("2026-12-06", "2026-12-08", day(2026, 12, 9));
assert.deepEqual(st, { text: "انتهى منذ يوم واحد", cls: "overdue" });
st = U.courseStatus("2026-12-06", "2026-12-08", day(2026, 12, 4)); assert.equal(st.text, "يبدأ بعد يومين");
st = U.courseStatus("2026-12-06", "2027-01-30", day(2026, 12, 6));
assert.equal(st.cls, "ok"); assert.equal(st.text, "متبقي 56 يوماً");
assert.equal(U.courseStatus("2026-12-06", "", day(2026, 12, 6)), null);

// ---- عدّاد الفقس و(باذن الله) ----
const T = (y, m, dd) => new Date(y, m - 1, dd);
assert.equal(U.hatchCountdown("2026-12-25", T(2026, 12, 21)), 4);
assert.equal(U.hatchCountdown("2026-12-21", T(2026, 12, 21)), null);  // يوم الفقس: يختفي العدّاد
assert.equal(U.hatchCountdown("2026-12-20", T(2026, 12, 21)), null);
assert.equal(U.hatchCountdown("", T(2026, 12, 21)), null);

// ---- عمر الطير بالأيام حتى إكمال شهر ----
assert.equal(U.birdAgeDays("2026-12-21", T(2026, 12, 21)), 0);          // فقس اليوم
assert.equal(U.birdAgeDays("2026-12-10", T(2026, 12, 21)), 11);
assert.equal(U.birdAgeDays("2026-11-21", T(2026, 12, 20)), 29);         // آخر يوم يظهر
assert.equal(U.birdAgeDays("2026-11-21", T(2026, 12, 21)), null);       // أكمل شهراً: يختفي
assert.equal(U.birdAgeDays("2026-01-31", T(2026, 2, 27)), 27);
assert.equal(U.birdAgeDays("2026-01-31", T(2026, 2, 28)), null);        // شهر من 31 كانون الثاني = 28 شباط
assert.equal(U.birdAgeDays("2026-12-25", T(2026, 12, 21)), null);       // لم يفقس بعد
assert.equal(U.ageText(0), "فقس اليوم");
assert.equal(U.ageText(1), "العمر: يوم واحد");
assert.equal(U.ageText(11), "العمر: 11 يوماً");

// ---- سنة الحجل: اليدوية ثم تاريخ الفقس مع إزاحة آخر 3 أشهر ----
assert.equal(U.parseRingYear("2026"), 2026);
assert.equal(U.parseRingYear("٢٠٢٦"), 2026);
assert.equal(U.parseRingYear("26"), null);
assert.equal(U.parseRingYear("20266"), null);
assert.equal(U.parseRingYear(""), null);
assert.equal(U.ringYearFor("", "2023-11-10"), 2024);   // فقس تشرين الثاني 2023 => 2024
assert.equal(U.ringYearFor("", "2023-09-30"), 2023);
assert.equal(U.ringYearFor("", "2023-10-01"), 2024);
assert.equal(U.ringYearFor("", "2023-12-31"), 2024);
assert.equal(U.ringYearFor("2025", "2023-11-10"), 2025); // اليدوية أولاً
assert.equal(U.ringYearFor("", ""), null);
assert.equal(U.formatRingDisplay("77", "2023-11-10"), "77-2024");
assert.equal(U.formatRingDisplay("77", "2023-11-10", "2023"), "77-2023");
assert.equal(U.formatRingDisplay("77", "", "2027"), "77-2027");
assert.equal(U.formatRingDisplay("77", "2026-04-02"), "77-2026");

// ---- لون الحجل: السنة المُدخلة ثم تاريخ الفقس ----
assert.equal(U.ringColorForPigeon("2027", "2026-04-01"), "أحمر فاتح FCI");
assert.equal(U.ringColorForPigeon("", "2026-04-01"), "أزرق FCI");
assert.equal(U.ringColorForPigeon("", "2026-11-01"), "أحمر فاتح FCI");   // الأشهر 10-12 للسنة التالية
assert.equal(U.ringColorForPigeon("", ""), null);
assert.equal(U.ringColorForPigeon("abc", "2026-04-01"), "أزرق FCI");
assert.equal(U.ancestorAutoColor("55", "2028"), "أخضر FCI");
assert.equal(U.ancestorAutoColor("55-2027", ""), "أحمر فاتح FCI");
assert.equal(U.ancestorAutoColor("55", ""), null);

// ---- الجيل الرابع ----
assert.equal(U.GG_SLOTS.length, 8);
assert.equal(U.hasGreatGrandparents({ gg_pgf_f: "9" }), true);
assert.equal(U.hasGreatGrandparents({ gg_pgf_f: "  ", father_ring: "1" }), false);
assert.equal(U.hasGreatGrandparents({}), false);

// ---- CSV: سنة الحجل وبيانات الفقد ----
const c2 = U.csvRowsToPigeons(U.parseCsv(
  "رقم الحجل,سنة الحجل,تاريخ الفقس,سبب الفقد,تاريخ الفقد\n" +
  "1,2027,2026-04-01,,\n" +          // اللون من السنة لا من الفقس
  "2,,2026-04-01,بيع,2026-12-01\n" +
  "3,26,2026-04-01,,\n"));           // سنة غير صحيحة
assert.equal(c2.parsed.length, 2);
assert.equal(c2.parsed[0].ring_color, "أحمر فاتح FCI");
assert.equal(c2.parsed[0].out, undefined);
assert.equal(c2.parsed[1].out, true);
assert.equal(c2.parsed[1].out_reason, "بيع");
assert.equal(c2.errors.length, 1);

console.log("utils tests passed");
