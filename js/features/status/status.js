// Fitur pelanggan: pantau status pesanan
VIEWS.status = function () {
  const l = db.orders.filter((o) => o.user === meName).reverse();
  return (
    `<div class=page-head><h1>Pesanan saya</h1><p class=mu>Pantau konfirmasi pembayaran dan proses dapur di sini.</p></div>` +
    (l.map((o) => ocard(o, false)).join("") ||
      `<div class="card state-card"><b>Belum ada pesanan</b><p class=mu>Pilih menu dari katalog untuk mulai memesan.</p><a class=btn href="#katalog">Lihat menu</a></div>`)
  );
};
