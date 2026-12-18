// Fitur admin: catat pesanan dan tandai pembayaran lunas/DP
VIEWS.pesanan = function () {
  const ordered = db.orders.slice().reverse();
  const pending = ordered.filter((o) => !o.dpPaid);
  const paid = ordered.filter((o) => o.dpPaid);
  return (
    `<div class=page-head><h1>Pesanan</h1><p class=mu>Cek bukti bayar dari pelanggan lalu konfirmasi agar masuk antrean dapur.</p></div>` +
    `<details class="card fold"><summary>Catat pesanan dari WhatsApp / tatap muka</summary><form data-f=addOrder><div class=g2><div><label for=ord-name>Nama pelanggan</label><input id=ord-name name=name required></div><div><label for=ord-wa>Nomor WhatsApp</label><input id=ord-wa name=wa inputmode=tel required placeholder="08xxxxxxxxxx"></div></div><div class=g2><div><label for=ord-prod>Menu</label><select id=ord-prod name=product>${db.products.map((p) => `<option value="${p.id}">${esc(p.name)} (${rp(p.price)})</option>`).join("")}</select></div><div><label for=ord-pay>Jenis pembayaran</label><select id=ord-pay name=payType><option value=dp>DP 20%</option><option value=full>Lunas (100%)</option></select></div></div><div class=g2><div><label for=ord-qty>Jumlah (pcs)</label><input id=ord-qty type=number name=qty min=1 value=10 required></div><div><label for=ord-date>Tanggal ambil</label><input id=ord-date type=date name=date min=${today()} value=${today()} required></div></div><button class=btn style="margin-top:16px">Simpan pesanan</button></form></details>` +
    (pending.length
      ? `<div class=section-head><h2>Menunggu konfirmasi bayar</h2><small>${pending.length} pesanan</small></div>` +
        pending.map((o) => ocard(o, true)).join("")
      : "") +
    `<div class=section-head><h2>${pending.length ? "Sudah terkonfirmasi" : "Semua pesanan"}</h2><small>${paid.length} pesanan</small></div>` +
    (paid.map((o) => ocard(o, true)).join("") ||
      empty(pending.length ? "Belum ada pesanan yang terkonfirmasi." : "Belum ada pesanan."))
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
  confirmDpId = null;
  await refreshData();
  render();
  toast("Pembayaran dicatat sebagai pemasukan.");
};
