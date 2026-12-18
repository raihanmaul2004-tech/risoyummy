// Fitur admin: beranda ringkas
VIEWS.dash = function () {
  const i = sum("Pemasukan"),
    e = sum("Pengeluaran"),
    net = i - e,
    w = db.orders.filter((o) => !o.dpPaid).length,
    q = db.orders.filter((o) => o.dpPaid && o.prod !== "Siap").length;
  return (
    `<div class=page-head><h1>Beranda</h1><p class=mu>Ringkasan keuangan dan antrean pesanan Risol Yummy.</p></div>` +
    `<div class=kpi><div><small>Pemasukan</small><b class=val-ok>${rp(i)}</b></div><div><small>Pengeluaran</small><b class=val-bd>${rp(e)}</b></div><div><small>Saldo bersih</small><b class="${net < 0 ? "val-bd" : ""}">${net < 0 ? "-" : ""}${rp(Math.abs(net))}</b></div></div>` +
    `<div class=g2><a class="card stat-link${w ? " alert" : ""}" href="#pesanan"><b>${w}</b><span>Menunggu konfirmasi bayar</span></a><a class="card stat-link" href="#dapur"><b>${q}</b><span>Pesanan di dapur</span></a></div>` +
    `<div class=section-head><h2>Pesanan terbaru</h2><small>${db.orders.length} total</small></div>` +
    (db.orders
      .slice(-5)
      .reverse()
      .map((o) => ocard(o, true))
      .join("") || empty("Belum ada pesanan masuk."))
  );
};
