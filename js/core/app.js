// Inti aplikasi: router, render, dan penangan klik/form
let view = location.hash.slice(1);
let lastView = "";
const VIEWS = {}; // halaman, diisi oleh tiap fitur
const acts = {}; // aksi tombol (data-a), diisi oleh tiap fitur
const forms = {}; // aksi form (data-f), diisi oleh tiap fitur
function render() {
  const u = user();
  document.body.classList.toggle("in", !!u);
  if (!u) {
    lastView = "";
    $("#app").innerHTML = authHTML();
    return;
  }
  const nav = NAV[u.role];
  if (!nav.some((n) => n[0] === view)) view = nav[0][0];
  const viewChanged = view !== lastView;
  lastView = view;
  $("#app").innerHTML =
    `<header class=top><span class=brand>Risol Yummy</span><div class=who><small>Halo, ${esc(u.name)}</small><button class="btn sm" data-a=logout>Keluar</button></div></header><nav class=nav aria-label="Menu utama">${nav.map((n) => `<a href="#${n[0]}" class="${n[0] === view ? "on" : ""}"><span>${n[1]}</span>${n[2]}</a>`).join("")}</nav><main>${VIEWS[view]()}</main>`;
  if (viewChanged) window.scrollTo(0, 0);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (b) {
    Promise.resolve(acts[b.dataset.a](b.dataset)).catch((error) =>
      toast(error.message),
    );
  }
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target;
  Promise.resolve(forms[f.dataset.f](Object.fromEntries(new FormData(f)))).catch(
    (error) => toast(error.message),
  );
});
window.addEventListener("hashchange", () => {
  view = location.hash.slice(1);
  render();
});
