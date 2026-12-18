// Fungsi bantu umum
const $ = (s) => document.querySelector(s);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const rp = (n) => "Rp " + Number(n).toLocaleString("id-ID");
const today = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};
const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function fmtDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return esc(iso || "-");
  const mon = MONTHS_ID[Number(m[2]) - 1];
  return mon ? `${Number(m[3])} ${mon} ${m[1]}` : esc(iso);
}
const empty = (t) => `<p class="card mu state-card">${t}</p>`;
const sum = (t) =>
  db.tx.filter((x) => x.type === t).reduce((a, x) => a + x.amount, 0);
let toastTimer = null;
function toast(m) {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 3500);
}
