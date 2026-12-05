"use strict";
const $ = (s, r = document) => r.querySelector(s);
const fmt = n => "NT$ " + Math.round(n).toLocaleString("zh-TW");
const num = v => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KEY = "fq-tw-v1";

/* ---------- 分頁 ---------- */
document.querySelectorAll("nav [role=tab]").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll("nav [role=tab]").forEach(x => x.setAttribute("aria-selected", x === b));
  document.querySelectorAll(".tab").forEach(t => t.hidden = t.id !== "tab-" + b.dataset.tab);
}));

/* ---------- 報價單 ---------- */
const form = $("#quoteForm"), itemsBox = $("#items"), preview = $("#preview");
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function defaults() {
  const t = today();
  return { quoteNo: "Q" + t.replace(/-/g, "") + "-01", quoteDate: t, validUntil: addDays(t, 30), taxMode: "none", discount: "0",
    items: [{ name: "", qty: "1", price: "" }] };
}
function load() {
  try { return Object.assign(defaults(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch { return defaults(); }
}
function addItemRow(it = { name: "", qty: "1", price: "" }) {
  const row = el("div", "item");
  const mk = (k, ph, type) => { const i = el("input"); i.dataset.k = k; i.placeholder = ph; i.value = it[k] ?? ""; i.setAttribute("aria-label", ph);
    if (type) { i.type = "number"; i.min = "0"; i.step = "any"; } return i; };
  const del = el("button", null, "×"); del.type = "button"; del.title = "刪除項目"; del.setAttribute("aria-label", "刪除項目");
  del.onclick = () => { row.remove(); if (!itemsBox.children.length) addItemRow(); render(); };
  row.append(mk("name", "項目說明"), mk("qty", "數量", 1), mk("price", "單價", 1), del);
  itemsBox.append(row);
}
function readState() {
  const s = Object.fromEntries(new FormData(form));
  s.items = [...itemsBox.children].map(r => Object.fromEntries([...r.querySelectorAll("input")].map(i => [i.dataset.k, i.value])));
  return s;
}
function fill(s) {
  for (const f of form.elements) if (f.name && s[f.name] != null) f.value = s[f.name];
  itemsBox.replaceChildren(); (s.items.length ? s.items : [{}]).forEach(addItemRow);
}
function totals(s) {
  const lines = s.items.filter(i => i.name.trim() || num(i.price)).map(i => ({ name: i.name, qty: num(i.qty), price: num(i.price), amt: num(i.qty) * num(i.price) }));
  const sub = lines.reduce((a, l) => a + l.amt, 0);
  const base = Math.max(0, sub - num(s.discount));
  let tax = 0, total = base;
  if (s.taxMode === "add") { tax = Math.round(base * 0.05); total = base + tax; }
  else if (s.taxMode === "incl") { tax = Math.round(base - base / 1.05); }
  return { lines, sub, discount: Math.min(sub, num(s.discount)), tax, total };
}
function render() {
  const s = readState(), t = totals(s);
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  const top = el("div", "top");
  top.append(el("p", "title", "報價單"));
  const meta = el("div", "meta");
  [["單號", s.quoteNo], ["日期", s.quoteDate], ["有效至", s.validUntil]].forEach(([k, v]) => v && meta.append(el("div", null, k + "　" + v)));
  top.append(meta);

  const parties = el("div", "parties");
  const party = (cap, name, rest) => { const d = el("div"); d.append(el("div", "cap", cap), el("div", "name", name || "—"));
    rest.filter(Boolean).forEach(x => d.append(el("div", null, x))); return d; };
  parties.append(
    party("報價方", s.sellerName, [s.sellerTaxId && "統編 " + s.sellerTaxId, s.sellerEmail, s.sellerPhone]),
    party("客戶", s.clientName, [s.clientContact && "聯絡人 " + s.clientContact, s.project && "專案 " + s.project]));

  const table = el("table"), head = el("tr");
  [["項目", ""], ["數量", "num"], ["單價", "num"], ["金額", "num"]].forEach(([h, c]) => head.append(el("th", c, h)));
  table.append(head);
  if (!t.lines.length) { const tr = el("tr"), td = el("td", "empty", "在左側新增項目"); td.colSpan = 4; tr.append(td); table.append(tr); }
  t.lines.forEach(l => { const tr = el("tr");
    tr.append(el("td", null, l.name), el("td", "num", l.qty.toLocaleString("zh-TW")), el("td", "num", fmt(l.price)), el("td", "num", fmt(l.amt))); table.append(tr); });

  const tt = el("table", "totals");
  const trow = (k, v, cls) => { const tr = el("tr", cls); tr.append(el("td", null, k), el("td", "num", v)); tt.append(tr); };
  trow("小計", fmt(t.sub));
  if (t.discount) trow("折扣", "− " + fmt(t.discount));
  if (s.taxMode === "add") trow("營業稅 5%", fmt(t.tax));
  if (s.taxMode === "incl") trow("內含營業稅 5%", fmt(t.tax));
  trow("總計", fmt(t.total), "grand");

  preview.replaceChildren(top, parties, table, tt);
  const block = (cap, text) => { if (!text.trim()) return; const b = el("div", "block"); b.append(el("div", "cap", cap), el("div", null, text)); preview.append(b); };
  block("付款方式", s.payment); block("備註 / 條款", s.notes);
}
fill(load());
form.addEventListener("input", render);
$("#addItem").onclick = () => { addItemRow(); itemsBox.lastChild.querySelector("input").focus(); render(); };
$("#printBtn").onclick = () => window.print();
$("#resetBtn").onclick = () => { if (confirm("確定清空所有欄位？")) { localStorage.removeItem(KEY); form.reset(); fill(defaults()); render(); } };
render();

/* ---------- 實拿試算 ---------- */
function deductions(gross, o) {
  const taxRaw = Math.floor(gross * o.wh / 100);
  const tax = taxRaw > 2000 ? taxRaw : 0;              // 應扣稅額不超過 2,000 元免扣
  const nhi = !o.union && o.nhi > 0 && gross >= o.nhiMin ? Math.round(gross * o.nhi / 100) : 0;
  return { tax, nhi, net: gross - tax - nhi };
}
function grossFor(net, o) {                             // 找出實拿不低於目標的最小報價
  const cap = Math.ceil(net / Math.max(0.05, 1 - (o.wh + o.nhi) / 100)) + 2;
  for (let g = net; g <= cap; g++) if (deductions(g, o).net >= net) return g;
  return cap;
}
function renderNet() {
  const rev = $("input[name=netMode]:checked").value === "rev";
  $("#netAmtLabel").textContent = rev ? "想實拿的金額（元）" : "報價金額（元）";
  const o = { wh: num($("#whRate").value), nhi: num($("#nhiRate").value), nhiMin: num($("#nhiMin").value), union: $("#unionIns").checked };
  const amt = Math.min(Math.round(num($("#netAmt").value)), 1e8);
  const gross = rev ? grossFor(amt, o) : amt, d = deductions(gross, o);
  const tb = el("table");
  const r = (k, v, cls) => { const tr = el("tr", cls); tr.append(el("td", null, k), el("td", null, v)); tb.append(tr); };
  r(rev ? "建議報價" : "報價金額", fmt(gross), rev ? "big" : "");
  r("扣繳稅款" + (d.tax ? "" : "（未達起扣）"), "− " + fmt(d.tax));
  r("二代健保補充保費" + (d.nhi ? "" : o.union ? "（工會投保免扣）" : "（未達起扣）"), "− " + fmt(d.nhi));
  r("入帳實拿", fmt(d.net), rev ? "" : "big");
  $("#netOut").replaceChildren(tb);
}
$("#tab-net").addEventListener("input", renderNet); renderNet();

/* ---------- 時薪試算 ---------- */
function renderRate() {
  const v = id => num($(id).value);
  const keep = 1 - Math.min(v("#rTax"), 90) / 100;
  const need = (v("#rIncome") + v("#rCost")) / keep;
  const hours = v("#rDays") * v("#rHours") * Math.min(v("#rBill"), 100) / 100;
  const tb = el("table");
  const r = (k, val, cls) => { const tr = el("tr", cls); tr.append(el("td", null, k), el("td", null, val)); tb.append(tr); };
  r("每月需開出的報價總額", fmt(need));
  r("每月可計費時數", hours ? hours.toFixed(1) + " 小時" : "—");
  r("建議時薪", hours ? fmt(Math.ceil(need / hours / 10) * 10) : "—", "big");
  r("換算日薪（" + v("#rHours") + " 小時）", hours ? fmt(Math.ceil(need / hours * v("#rHours") / 100) * 100) : "—");
  $("#rateOut").replaceChildren(tb);
}
$("#tab-rate").addEventListener("input", renderRate); renderRate();

/* ---------- 變現區塊（依 config.js，未設定則不顯示） ---------- */
(function () {
  const c = window.SITE_CONFIG || {}, box = $("#support");
  const ok = u => /^https:\/\//.test(u || "");
  const link = (u, text, cls) => { const a = el("a", "btn " + cls, text); a.href = u; a.target = "_blank"; a.rel = "noopener"; box.append(a); };
  if (ok(c.proUrl)) link(c.proUrl, "取得" + (c.proLabel || "進階範本"), "primary");
  if (ok(c.donateUrl)) link(c.donateUrl, "☕ 這個工具幫到你了？請我喝杯咖啡", "");
  box.hidden = !box.children.length;
  if (/^ca-pub-\d+$/.test(c.adsenseClient || "")) {
    const s = el("script"); s.async = true; s.crossOrigin = "anonymous";
    s.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + c.adsenseClient;
    document.head.append(s);
  }
})();
