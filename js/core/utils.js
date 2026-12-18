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
const today = () => new Date().toISOString().slice(0, 10);
const empty = (t) => `<p class="card mu">${t}</p>`;
const sum = (t) =>
  db.tx.filter((x) => x.type === t).reduce((a, x) => a + x.amount, 0);
function toast(m) {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 3500);
}
