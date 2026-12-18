// Fitur admin: beranda ringkas
VIEWS.dash = function () {
  const i = sum("Pemasukan"),
    e = sum("Pengeluaran"),
    w = db.orders.filter((o) => !o.dpPaid).length,
    q = db.orders.filter((o) => o.dpPaid && o.prod !== "Siap").length;
  return (
    `<h2>Beranda</h2><div class=kpi><div><small>Pemasukan</small><b>${rp(i)}</b></div><div><small>Pengeluaran</small><b>${rp(e)}</b></div></div><div class=g2 style="margin-bottom:12px"><a class="card" href="#pesanan" style="text-decoration:none;color:inherit;margin:0"><b style="font-size:26px">${w}</b><br>menunggu konfirmasi bayar</a><a class="card" href="#dapur" style="text-decoration:none;color:inherit;margin:0"><b style="font-size:26px">${q}</b><br>pesanan di dapur</a></div><h3 style="margin:16px 0 8px">Pesanan terbaru</h3>` +
    (db.orders
      .slice(-5)
      .reverse()
      .map((o) => ocard(o, true))
      .join("") || empty("Belum ada pesanan."))
  );
};
