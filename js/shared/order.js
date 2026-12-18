// Dipakai bersama: buat pesanan dan render kartu pesanan.
let confirmDpId = null;
async function newOrder(o) {
  await apiRequest("order-create", {
    items: o.items,
    product_id: o.productId,
    quantity: o.qty,
    pickup_date: o.date,
    name: o.name,
    wa: o.wa,
    payment_type: o.paymentType || "dp",
    payment_proof: o.paymentProof || null,
  });
  await refreshData();
}
const isFullPay = (o) => o.payType === "full" || o.dp >= o.total;
const dpb = (o) => {
  const full = isFullPay(o);
  return o.dpPaid
    ? `<span class="badge ok">${full ? "Lunas" : "DP lunas"}</span>`
    : `<span class="badge bd">${full ? "Belum lunas" : "Belum DP"}</span>`;
};
const prb = (o) =>
  `<span class="badge ${o.prod === "Siap" ? "ok" : o.prod === "Diproses" ? "wn" : ""}">${o.prod}</span>`;
function waLink(o) {
  const full = isFullPay(o);
  const payText = full
    ? `Saya sudah bayar lunas ${rp(o.total)}.`
    : `Saya sudah transfer DP ${rp(o.dp)}.`;
  return (
    "https://wa.me/" +
    db.wa +
    "?text=" +
    encodeURIComponent(
      `Halo Risol Yummy, saya ${o.name}. Pesanan #${o.id}: ${o.product} (total ${o.qty} pcs). ${payText}`,
    )
  );
}
function stepper(o) {
  const full = isFullPay(o);
  const a = o.dpPaid,
    b = o.prod === "Diproses" || o.prod === "Siap",
    c = o.prod === "Siap";
  return `<div class=st><i class="${a ? "d" : ""}">${full ? "Bayar lunas" : "Bayar DP"}</i><i class="${b ? "d" : ""}">Dimasak</i><i class="${c ? "d" : ""}">Siap diambil</i></div>`;
}
function ocard(o, adm) {
  const full = isFullPay(o);
  const proof = o.proof
    ? `<details class=order-proof><summary>Lihat bukti pembayaran</summary><img src="${esc(o.proof)}" alt="Bukti pembayaran pesanan #${o.id}"></details>`
    : "";
  const itemText =
    o.items && o.items.length > 1
      ? `<ul class=order-items>${o.items.map((it) => `<li>${esc(it.name)} × ${it.qty}</li>`).join("")}</ul>`
      : `<strong>${esc(o.product)}</strong> × ${o.qty}<br>`;
  const paySummary = full
    ? `Total ${rp(o.total)} (Lunas 100%)`
    : `Total ${rp(o.total)} · DP 20% ${rp(o.dp)}`;
  const actionBtn = !o.dpPaid
    ? adm
      ? confirmDpId === o.id
        ? `<div class=confirm-bar><p>Pastikan transfer ${full ? rp(o.total) : rp(o.dp)} sudah masuk ke rekening.</p><div class=g2><button type=button class="btn gd" data-a=dp data-id=${o.id}>Ya, sudah masuk</button><button type=button class="btn sec" data-a=nodp>Batal</button></div></div>`
        : `<button type=button class="btn gd" data-a=askdp data-id=${o.id}>${full ? "Konfirmasi lunas" : "Konfirmasi DP lunas"}</button>`
      : `<a class="btn gd" target=_blank rel=noopener href="${waLink(o)}">Konfirmasi lewat WhatsApp</a>`
    : "";
  return `<article class=card><div class=rowb><b>#${o.id} ${esc(o.name)}</b>${dpb(o)}</div><div class=order-meta>${itemText}Ambil ${fmtDate(o.date)}${adm ? `<br>WhatsApp: ${esc(o.wa)}` : ""}<br>${paySummary}</div>${stepper(o)}${proof}${actionBtn}</article>`;
}
acts.askdp = function (d) {
  confirmDpId = +d.id;
  render();
};
acts.nodp = function () {
  confirmDpId = null;
  render();
};
