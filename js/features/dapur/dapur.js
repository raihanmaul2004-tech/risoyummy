// Fitur admin: antrean dapur
VIEWS.dapur = function () {
  const byDate = (a, b) => String(a.date).localeCompare(String(b.date)) || a.id - b.id;
  const q = db.orders.filter((o) => o.dpPaid && o.prod !== "Siap").sort(byDate),
    d = db.orders.filter((o) => o.dpPaid && o.prod === "Siap").sort(byDate).reverse(),
    w = db.orders.filter((o) => !o.dpPaid).length;
  const card = (o) => {
    const detail =
      o.items && o.items.length > 1
        ? `<ul class=order-items>${o.items.map((it) => `<li><strong>${esc(it.name)}</strong> × ${it.qty} pcs</li>`).join("")}</ul>`
        : `<p class=kitchen-item><strong>${esc(o.product)}</strong> × ${o.qty} pcs</p>`;
    return `<article class=card><div class=rowb><b>#${o.id} ${esc(o.name)}</b>${prb(o)}</div>${detail}<p class=kitchen-date>Ambil ${fmtDate(o.date)}</p>${o.prod === "Menunggu" ? `<button type=button class=btn data-a=prod data-id=${o.id} data-s=Diproses>Mulai masak</button>` : o.prod === "Diproses" ? `<button type=button class="btn gd" data-a=prod data-id=${o.id} data-s=Siap>Tandai siap diambil</button>` : ""}</article>`;
  };
  return (
    `<div class=page-head><h1>Dapur</h1><p class=mu>${w ? `${w} pesanan menunggu konfirmasi bayar sebelum masuk antrean.` : "Semua pesanan masuk sudah terkonfirmasi bayar."}</p></div>` +
    `<div class=section-head><h2>Antrean masak</h2><small>${q.length} pesanan</small></div>` +
    (q.map(card).join("") || empty("Tidak ada antrean masak saat ini.")) +
    (d.length
      ? `<div class=section-head><h2>Siap diambil</h2><small>${d.length} pesanan</small></div>` +
        d.map(card).join("")
      : "")
  );
};
acts.prod = async function (d) {
  await apiRequest("order-status", { id: +d.id, status: d.s });
  await refreshData();
  render();
  toast(d.s === "Siap" ? "Pesanan ditandai siap diambil." : "Pesanan mulai dimasak.");
};
