// Fitur admin: pemasukan dan pengeluaran
VIEWS.uang = function () {
  const i = sum("Pemasukan"),
    e = sum("Pengeluaran");
  return (
    `<h2>Keuangan</h2><div class=kpi><div><small>Pemasukan</small><b>${rp(i)}</b></div><div><small>Pengeluaran</small><b>${rp(e)}</b></div></div><form class=card data-f=addTx><label>Jenis</label><select name=type><option>Pemasukan</option><option>Pengeluaran</option></select><label>Nominal (Rp)</label><input type=number name=amount min=1 required><label>Keterangan</label><input name=desc required placeholder="Contoh: belanja tepung"><label>Tanggal</label><input type=date name=date value=${today()} required><button class=btn style="margin-top:14px">Simpan transaksi</button></form><h3 style="margin:16px 0 8px">Riwayat</h3>` +
    (db.tx
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .map(
        (t) =>
          `<div class="card rowb"><div><b>${esc(t.desc)}</b><br><small class=mu>${t.date}</small></div><b style="color:var(${t.type === "Pemasukan" ? "--ok" : "--bd"})">${t.type === "Pemasukan" ? "" : "-"}${rp(t.amount)}</b></div>`,
      )
      .join("") || empty("Belum ada transaksi."))
  );
};
forms.addTx = async function (f) {
  await apiRequest("transaction-create", {
    type: f.type,
    amount: +f.amount,
    desc: f.desc.trim(),
    date: f.date,
  });
  await refreshData();
  render();
  toast("Transaksi disimpan.");
};
