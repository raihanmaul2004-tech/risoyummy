// Fitur admin: catat pesanan dan tandai pembayaran lunas/DP
VIEWS.pesanan = function () {
  return (
    `<h2>Catat pesanan masuk</h2><p class=mu>Untuk pesanan dari WhatsApp atau tatap muka.</p><form class=card data-f=addOrder><label>Nama pelanggan</label><input name=name required><label>Nomor WhatsApp</label><input name=wa inputmode=tel required placeholder="08xxxxxxxxxx"><label>Menu</label><select name=product>${db.products.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select><div class=g2><div><label>Jumlah</label><input type=number name=qty min=1 value=10 required></div><div><label>Tanggal ambil</label><input type=date name=date min=${today()} required></div></div><label>Jenis pembayaran</label><select name=payType><option value=dp>DP 20%</option><option value=full>Lunas (100%)</option></select><button class=btn style="margin-top:14px">Simpan pesanan</button></form><h3 style="margin:16px 0 8px">Semua pesanan</h3>` +
    (db.orders
      .slice()
      .reverse()
      .map((o) => ocard(o, true))
      .join("") || empty("Belum ada pesanan."))
  );
};
forms.addOrder = async function (f) {
  const q = Math.max(1, +f.qty);
  await newOrder({
    productId: +f.product,
    name: f.name.trim(),
    wa: f.wa.trim(),
    qty: q,
    date: f.date,
    paymentType: f.payType === "full" ? "full" : "dp",
  });
  render();
  toast("Pesanan disimpan.");
};
acts.dp = async function (d) {
  await apiRequest("order-dp", { id: +d.id });
  await refreshData();
  render();
  toast("Pembayaran dicatat sebagai pemasukan.");
};
