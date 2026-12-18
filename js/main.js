// Titik mulai (dimuat paling akhir)
function boot() {
  $("#app").innerHTML =
    `<main><div class="card state-card" role="status"><b>Memuat Risol Yummy...</b><p class=mu>Mengambil data menu dan pesanan.</p></div></main>`;
  refreshData()
    .then(render)
    .catch((error) => {
      $("#app").innerHTML =
        `<main><div class="card state-card" role=alert><b>Server tidak dapat diakses</b><p class=mu>${esc(error.message)}</p><button type=button class=btn id=retry-boot>Coba muat ulang</button></div></main>`;
      const retry = $("#retry-boot");
      if (retry) retry.addEventListener("click", boot);
    });
}
boot();
