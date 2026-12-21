import assert from "node:assert/strict";
import { certificateInnerHtml } from "../www/js/certificate.js";
const a = certificateInnerHtml({ ring_number: "1", name: "أ", hatch_date: "2026-04-01", ring_color: "أزرق FCI", father_ring: "9-2027" }, "data:image/jpeg;base64,AAAA");
const b = certificateInnerHtml({ ring_number: "2", name: "<b>ب</b>" }, null);
const c = certificateInnerHtml({ ring_number: "3" }, "data:image/jpeg;base64,CCCC");
assert.ok(a.includes("base64,AAAA") && !a.includes("CCCC") && !a.includes("لا توجد صورة"));
assert.ok(b.includes("لا توجد صورة") && !b.includes("base64"));
assert.ok(c.includes("base64,CCCC") && !c.includes("AAAA"));
assert.ok(a.includes("1-2026"));                 // رقم الحجل-سنة الفقس
assert.ok(a.includes("#F58AA5"));                // لون الأب من سنة حجله 2027
assert.ok(b.includes("&lt;b&gt;"));              // تهريب HTML
assert.ok(a.includes("جد الطير (من الأب)") && a.includes("جدة الطير (من الأم)"));
assert.ok(!a.includes(">جد الأب<"));

// سنة الشهادة: فقس تشرين الثاني 2023 => 2024، والسنة اليدوية أولاً
const d1 = certificateInnerHtml({ ring_number: "5", hatch_date: "2023-11-10" }, null);
assert.ok(d1.includes("5-2024") && !d1.includes("5-2023"));
const d2 = certificateInnerHtml({ ring_number: "5", hatch_date: "2023-11-10", ring_year: "2023" }, null);
assert.ok(d2.includes("5-2023"));
// السلالة والعش لا تظهر فارغة، وتظهر إن وُجدت
assert.ok(!a.includes("السلالة") && !a.includes("العش / القفص"));
const e1 = certificateInnerHtml({ ring_number: "6", strain: "كشميري", nest_box: "12" }, null);
assert.ok(e1.includes("السلالة") && e1.includes("كشميري") && e1.includes("العش / القفص"));
// خانات النسب: سنة ولون محفوظان
const f1 = certificateInnerHtml({ ring_number: "7", father_ring: "88", father_ring_year: "2028", mother_ring: "99", mother_ring_color: "أسود" }, null);
assert.ok(f1.includes("88-2028") && f1.includes("#8CCF00"));   // أخضر FCI لسنة 2028
assert.ok(f1.includes("#111111"));                              // لون يدوي للأم
// الجيل الرابع يظهر فقط عند وجود بيانات
assert.ok(!a.includes("gg-col"));
const g1 = certificateInnerHtml({ ring_number: "8", gg_pgf_f: "321" }, null);
assert.ok(g1.includes("gg-col") && g1.includes("321") && g1.includes("g4"));
console.log("certificate tests passed");
