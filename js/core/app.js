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
  const home = nav[0][0];
  $("#app").innerHTML =
    `<header class=top><a class=brand href="#${home}">Risol Yummy</a><div class=who><small>Halo, ${esc(u.name)}</small><button type=button class="btn sm" data-a=logout>Keluar</button></div></header><nav class=nav aria-label="Menu utama">${nav
      .map(
        (n) =>
          `<a href="#${n[0]}" class="${n[0] === view ? "on" : ""}"${n[0] === view ? ' aria-current="page"' : ""}><span>${n[1]}</span>${n[2]}</a>`,
      )
      .join("")}</nav><main>${VIEWS[view]()}</main>`;
  if (viewChanged) window.scrollTo(0, 0);
}

document.addEventListener("click", (e) => {
  if (e.target.classList && e.target.classList.contains("ov") && acts.closeCart) {
    acts.closeCart();
    return;
  }
  const b = e.target.closest("[data-a]");
  if (b && acts[b.dataset.a]) {
    Promise.resolve(acts[b.dataset.a](b.dataset)).catch((error) =>
      toast(error.message),
    );
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $(".ov") && acts.closeCart) {
    acts.closeCart();
  }
});

document.addEventListener("submit", async (e) => {
  const f = e.target;
  const handler = f.dataset && forms[f.dataset.f];
  if (!handler) return;
  e.preventDefault();
  if (f.dataset.busy === "1") return;
  f.dataset.busy = "1";
  const submitBtn = f.querySelector('button:not([type="button"])');
  if (submitBtn) submitBtn.disabled = true;
  try {
    await handler(Object.fromEntries(new FormData(f)));
  } catch (error) {
    toast(error.message);
  } finally {
    f.dataset.busy = "";
    if (submitBtn && submitBtn.isConnected) submitBtn.disabled = false;
  }
});

window.addEventListener("hashchange", () => {
  view = location.hash.slice(1);
  render();
});
