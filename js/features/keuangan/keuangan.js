// Fitur admin: pemasukan, pengeluaran, dan rekap penjualan per periode
let recapScope = "month"; // "today" | "month" | "all"
let recapMonth = ""; // YYYY-MM

function activeMonth() {
  return recapMonth || today().slice(0, 7);
}

function inPeriod(dateStr) {
  const d = String(dateStr || "");
  if (recapScope === "today") return d === today();
  if (recapScope === "month") return d.startsWith(activeMonth());
  return true;
}

function periodLabel() {
  if (recapScope === "today") return `Hari ini (${fmtDate(today())})`;
  if (recapScope === "month") {
    const [y, m] = activeMonth().split("-");
    const mon = MONTHS_ID[Number(m) - 1] || m;
    return `Bulan ${mon} ${y}`;
  }
  return "Semua waktu";
}

function parseOrderItems(o) {
  if (o.items && o.items.length) return o.items;
  const raw = String(o.product || "").trim();
  const multi = raw.split(",").map((s) => /^(.+?)\s*\((\d+)\)$/.exec(s.trim()));
  if (multi.length > 1 && multi.every(Boolean)) {
    return multi.map((m) => ({ name: m[1].trim(), qty: Number(m[2]) }));
  }
  return raw ? [{ name: raw, qty: Number(o.qty || 0) }] : [];
}

function buildRecap() {
  const txList = db.tx.filter((t) => inPeriod(t.date));
  const income = txList.filter((t) => t.type === "Pemasukan").reduce((a, x) => a + x.amount, 0);
  const expense = txList.filter((t) => t.type === "Pengeluaran").reduce((a, x) => a + x.amount, 0);
  const orders = db.orders.filter((o) => inPeriod(o.date));
  const paidOrders = orders.filter((o) => o.dpPaid);
  const unpaidCount = orders.length - paidOrders.length;
  const totalPcs = paidOrders.reduce((a, o) => a + Number(o.qty || 0), 0);
  const grossSales = paidOrders.reduce((a, o) => a + Number(o.total || 0), 0);
  const byMenu = {};
  for (const o of paidOrders) {
    for (const it of parseOrderItems(o)) {
      byMenu[it.name] = (byMenu[it.name] || 0) + Number(it.qty || 0);
    }
  }
  const topMenus = Object.entries(byMenu).sort((a, b) => b[1] - a[1]);
  return { txList, income, expense, net: income - expense, orders, paidOrders, unpaidCount, totalPcs, grossSales, topMenus };
}

function csvCell(v) {
  const s = String(v ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

VIEWS.uang = function () {
  const r = buildRecap();
  const label = periodLabel();
  const menuRows = r.topMenus.length
    ? `<ul class=recap-list>${r.topMenus
        .map(([name, qty]) => `<li><span>${esc(name)}</span><b>${qty} pcs</b></li>`)
        .join("")}</ul>`
    : `<p class=mu style="margin:12px 0 0">Belum ada pesanan terkonfirmasi pada periode ini.</p>`;

  return (
    `<div class=page-head><h1>Keuangan & Rekap</h1><p class=mu>Pantau pemasukan, pengeluaran, dan rekap penjualan per periode.</p></div>` +
    `<div class=period-bar><div class=period-tabs role=group aria-label="Filter periode"><button type=button class="${recapScope === "today" ? "on" : ""}" aria-pressed="${recapScope === "today"}" data-a=setPeriod data-p=today>Hari ini</button><button type=button class="${recapScope === "month" ? "on" : ""}" aria-pressed="${recapScope === "month"}" data-a=setPeriod data-p=month>Bulan ini</button><button type=button class="${recapScope === "all" ? "on" : ""}" aria-pressed="${recapScope === "all"}" data-a=setPeriod data-p=all>Semua</button></div><div class=period-actions>${recapScope === "month" ? `<label class=sr-only for=recap-month>Pilih bulan</label><input id=recap-month type=month value="${esc(activeMonth())}">` : ""}<button type=button class="btn sec sm" data-a=exportRecap>Unduh Laporan (Excel)</button></div></div>` +
    `<div class=kpi><div><small>Pemasukan · ${esc(label)}</small><b class=val-ok>${rp(r.income)}</b></div><div><small>Pengeluaran · ${esc(label)}</small><b class=val-bd>${rp(r.expense)}</b></div><div><small>Saldo bersih</small><b class="${r.net < 0 ? "val-bd" : ""}">${r.net < 0 ? "-" : ""}${rp(Math.abs(r.net))}</b></div></div>` +
    `<section class=card aria-label="Rekap penjualan"><div class=rowb><div><h3>Rekap penjualan</h3><small class=mu>${esc(label)}${r.unpaidCount ? ` · ${r.unpaidCount} pesanan belum bayar` : ""}</small></div><span class=badge>${r.paidOrders.length} pesanan bayar</span></div><div class=recap-stats><div><small>Total pesanan</small><b>${r.orders.length} order</b></div><div><small>Terjual (bayar)</small><b>${r.totalPcs} pcs</b></div><div><small>Omzet pesanan</small><b>${rp(r.grossSales)}</b></div></div>${menuRows}</section>` +
    `<form class=card data-f=addTx><h3>Catat transaksi manual</h3><div class=g2 style="margin-top:10px"><div><label for=tx-type>Jenis</label><select id=tx-type name=type><option>Pemasukan</option><option>Pengeluaran</option></select></div><div><label for=tx-amt>Nominal (Rp)</label><input id=tx-amt type=number name=amount min=1 required></div></div><div class=g2><div><label for=tx-desc>Keterangan</label><input id=tx-desc name=desc required placeholder="Contoh: belanja tepung"></div><div><label for=tx-date>Tanggal</label><input id=tx-date type=date name=date value=${today()} required></div></div><button class=btn style="margin-top:16px">Simpan transaksi</button></form>` +
    `<div class=section-head><h2>Riwayat transaksi</h2><small>${r.txList.length} catatan</small></div>` +
    (r.txList
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .map(
        (t) =>
          `<div class="card rowb tx-row"><div><b>${esc(t.desc)}</b><br><small class=mu>${fmtDate(t.date)}</small></div><b class="tx-amt ${t.type === "Pemasukan" ? "val-ok" : "val-bd"}">${t.type === "Pemasukan" ? "+" : "-"}${rp(t.amount)}</b></div>`,
      )
      .join("") || empty("Belum ada transaksi pada periode ini."))
  );
};

acts.setPeriod = function (d) {
  recapScope = d.p === "today" || d.p === "all" ? d.p : "month";
  render();
};

acts.exportRecap = function () {
  const r = buildRecap();
  const rows = [
    ["REKAP RISOL YUMMY", periodLabel()],
    [],
    ["RINGKASAN KEUANGAN", "NOMINAL (RP)"],
    ["Pemasukan", r.income],
    ["Pengeluaran", r.expense],
    ["Saldo Bersih", r.net],
    [],
    ["RINGKASAN PENJUALAN", "NILAI"],
    ["Total Pesanan Masuk", r.orders.length],
    ["Pesanan Terkonfirmasi Bayar", r.paidOrders.length],
    ["Pesanan Belum Bayar", r.unpaidCount],
    ["Total Pcs Terjual (Bayar)", r.totalPcs],
    ["Omzet Pesanan (Bayar)", r.grossSales],
    [],
    ["TERJUAL PER MENU", "QTY (PCS)"],
    ...(r.topMenus.length ? r.topMenus : [["Belum ada", 0]]),
    [],
    ["RIWAYAT TRANSAKSI", "JENIS", "NOMINAL (RP)", "KETERANGAN"],
    ...r.txList
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
      .map((t) => [t.date, t.type, t.amount, t.desc]),
  ];
  const csv = "\uFEFF" + rows.map((line) => line.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const suffix = recapScope === "today" ? today() : recapScope === "month" ? activeMonth() : "semua";
  a.href = url;
  a.download = `rekap-risol-yummy-${suffix}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast(`Rekap ${periodLabel()} diunduh.`);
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

document.addEventListener("change", (e) => {
  if (e.target && e.target.id === "recap-month" && e.target.value) {
    recapMonth = e.target.value;
    render();
  }
});
