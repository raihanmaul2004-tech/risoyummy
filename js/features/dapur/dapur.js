// Fitur admin: antrean dapur
VIEWS.dapur = function () {
  const q = db.orders.filter((o) => o.dpPaid && o.prod !== "Siap"),
    d = db.orders.filter((o) => o.dpPaid && o.prod === "Siap"),
    w = db.orders.filter((o) => !o.dpPaid).length;
  const card = (o) => {
    const detail =
      o.items && o.items.length > 1
        ? o.items.map((it) => `${esc(it.name)} (${it.qty} pcs)`).join(", ")
        : `<b>${esc(o.product)}</b>, ${o.qty} pcs`;
    return `<div class=card><div class=rowb><b>#${o.id} ${esc(o.name)}</b>${prb(o)}</div><p class=mu style="font-size:18px;margin:6px 0">${detail}<br>Ambil tanggal ${o.date}</p>${o.prod === "Menunggu" ? `<button class=btn data-a=prod data-id=${o.id} data-s=Diproses>Mulai masak</button>` : o.prod === "Diproses" ? `<button class="btn gd" data-a=prod data-id=${o.id} data-s=Siap>Tandai siap diambil</button>` : ""}</div>`;
  };
  return (
    `<h2>Dapur</h2><p class=mu>${w ? `${w} pesanan belum masuk antrean karena pembayaran belum dikonfirmasi.` : "Semua pesanan sudah terkonfirmasi bayar."}</p>` +
    (q.map(card).join("") || empty("Tidak ada antrean. Waktunya istirahat.")) +
    (d.length
      ? `<h3 style="margin:16px 0 8px">Siap diambil</h3>` + d.map(card).join("")
      : "")
  );
};
acts.prod = async function (d) {
  await apiRequest("order-status", { id: +d.id, status: d.s });
  await refreshData();
  render();
};
