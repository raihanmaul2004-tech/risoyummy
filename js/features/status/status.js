// Fitur pelanggan: pantau status pesanan
VIEWS.status = function () {
  const l = db.orders.filter((o) => o.user === meName).reverse();
  return (
    `<h2>Pesanan saya</h2><p class=mu>Pantau DP dan proses dapur di sini.</p>` +
    (l.map((o) => ocard(o, false)).join("") ||
      empty(`Belum ada pesanan. <a href="#katalog">Pilih menu dulu</a>.`))
  );
};
