// Fitur pelanggan: lihat menu, filter paket/kategori, keranjang belanja, dan checkout
let cart = {};
let checkoutOpen = false;
let payType = "dp"; // "dp" | "full"
let activeCat = "Semua";
let draftDate = "";
let draftWa = "";
let proofDataUrl = "";

const BANK_INFO = {
  bank: "BCA",
  owner: "Muhammad Raihan Maulana",
  number: "5500543380",
};
const calcDp = (total) => Math.ceil((total * 0.2) / 100) * 100;
const isPackage = (p) => /paket/i.test(`${p.cat || ""} ${p.name || ""}`);
const unitOf = (p) => (isPackage(p) ? "paket" : "pcs");

function productImage(p) {
  const label = `${p.name} ${p.cat}`.toLowerCase();
  if (label.includes("dadar")) return "src/assets/images/dadar_gulung_photo_1797575985849.jpg";
  if (label.includes("onde")) return "src/assets/images/onde_onde_photo_1797575986389.jpg";
  if (label.includes("ragout")) return "img/risol-ragout.svg";
  if (label.includes("sayur")) return "img/risol-sayur.svg";
  if (label.includes("frozen")) return "img/risol-frozen.svg";
  return "src/assets/images/risol_mayo_photo_1797575982298.jpg";
}

function getCartItems() {
  return db.products
    .map((p) => {
      const qty = Math.max(0, Number(cart[p.id] || 0));
      return qty > 0 ? { product: p, qty, subtotal: p.price * qty } : null;
    })
    .filter(Boolean);
}

function getCartTotals(items) {
  const qty = items.reduce((a, x) => a + x.qty, 0);
  const total = items.reduce((a, x) => a + x.subtotal, 0);
  const dp = calcDp(total);
  const due = payType === "full" ? total : dp;
  return { qty, total, dp, due };
}

function readImageAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.size) {
      reject(new Error("Silakan unggah bukti pembayaran terlebih dahulu."));
      return;
    }
    if (!/^image\//i.test(file.type)) {
      reject(new Error("Bukti pembayaran harus berupa file gambar."));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error("Ukuran foto maksimal 5 MB."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

VIEWS.katalog = function () {
  const items = getCartItems();
  const totals = getCartTotals(items);
  const cats = ["Semua", ...new Set(db.products.map((p) => p.cat).filter(Boolean))];
  if (!cats.includes(activeCat)) activeCat = "Semua";
  const visible = activeCat === "Semua" ? db.products : db.products.filter((p) => p.cat === activeCat);
  const catTabs =
    cats.length > 2
      ? `<div class=cat-tabs role=group aria-label="Filter kategori menu">${cats
          .map(
            (c) =>
              `<button type=button class="${c === activeCat ? "on" : ""}" aria-pressed="${c === activeCat}" data-a=setCat data-c="${esc(c)}">${esc(c)}</button>`,
          )
          .join("")}</div>`
      : "";

  return (
    `<section class=catalog-hero><h1>Jajanan rumahan hangat, dibuat sesuai pesanan.</h1><p class=mu>Pilih menu satuan atau paketan ke keranjang, tentukan tanggal ambil, lalu bayar DP 20% atau lunas lewat BCA atau QRIS.</p></section>` +
    `<section class=order-guide aria-label="Alur pemesanan"><div class=guide-step><span class=guide-number>1</span><div><b>Pilih menu atau paket</b><p>Tambah satuan, klik +10 untuk pesan banyak, atau pilih menu paketan.</p></div></div><div class=guide-step><span class=guide-number>2</span><div><b>Atur jadwal & bayar</b><p>Tentukan tanggal ambil dan pilih DP 20% atau Lunas.</p></div></div><div class=guide-step><span class=guide-number>3</span><div><b>Unggah bukti</b><p>Kirim bukti transfer BCA atau QRIS, lalu pantau di Pesanan saya.</p></div></div></section>` +
    `<section aria-labelledby=catalog-title${items.length ? ' style="padding-bottom:84px"' : ""}><div class=section-head><h2 id=catalog-title>Menu hari ini</h2><small>${visible.length} pilihan</small></div>${catTabs}<div class=product-grid>` +
    (visible
      .map((p, idx) => {
        const qty = Number(cart[p.id] || 0);
        const pkg = isPackage(p);
        const imgAttrs = idx < 2 ? 'fetchpriority="high"' : 'loading="lazy"';
        const ctrl =
          qty > 0
            ? `<div class=cart-qty><button type=button class="btn sec sm" data-a=cartDec data-id=${p.id} aria-label="Kurangi ${esc(p.name)}">−</button><span>${qty}</span><button type=button class="btn sm" data-a=cartInc data-id=${p.id} aria-label="Tambah ${esc(p.name)}">+</button></div>`
            : `<button type=button class=btn data-a=cartAdd data-id=${p.id}>${pkg ? "+ Pilih paket" : "+ Keranjang"}</button>`;
        const quickRow = !pkg
          ? `<div class=qty-quick aria-label="Tambah jumlah cepat ${esc(p.name)}"><button type=button data-a=cartAddN data-id=${p.id} data-n=5>+5 pcs</button><button type=button data-a=cartAddN data-id=${p.id} data-n=10>+10 pcs</button><button type=button data-a=cartAddN data-id=${p.id} data-n=20>+20 pcs</button></div>`
          : "";
        return `<article class="card product-card"><div class=product-photo><img src="${productImage(p)}" alt="${esc(p.name)}" width=400 height=250 ${imgAttrs} referrerpolicy="no-referrer"><span class="badge${pkg ? " pkg" : ""}">${esc(p.cat)}</span></div><div class=product-info><h3>${esc(p.name)}</h3><p class=mu>${esc(p.desc)}</p><div class=product-buy><b class=price>${rp(p.price)} <small>/ ${unitOf(p)}</small></b>${ctrl}</div>${quickRow}</div></article>`;
      })
      .join("") || empty("Menu belum tersedia.")) +
    `</div></section>` +
    cartBar(items, totals) +
    modal(items, totals)
  );
};

function cartBar(items, totals) {
  if (!items.length) return "";
  return `<div class=cart-bar role=region aria-label="Ringkasan keranjang"><div><b>${items.length} menu · ${totals.qty} item</b><small>Total ${rp(totals.total)}</small></div><button type=button class="btn gd" data-a=openCart>Checkout</button></div>`;
}

function modal(items, totals) {
  if (!checkoutOpen || !items.length) return "";
  const needWa = !(user() && user().wa);
  const pickupDate = draftDate || today();
  const waField = needWa
    ? `<label for=co-wa>Nomor WhatsApp</label><input id=co-wa name=wa inputmode=tel required value="${esc(draftWa)}" placeholder="08xxxxxxxxxx">`
    : "";
  const listHtml = items
    .map(
      ({ product, qty, subtotal }) =>
        `<div class=cart-row><div><b>${esc(product.name)}</b><small>${rp(product.price)} × ${qty} ${unitOf(product)} = ${rp(subtotal)}</small></div><div class=cart-qty><button type=button class="btn sec sm" data-a=cartDec data-id=${product.id} aria-label="Kurangi ${esc(product.name)}">−</button><span>${qty}</span><button type=button class="btn sm" data-a=cartInc data-id=${product.id} aria-label="Tambah ${esc(product.name)}">+</button></div></div>`,
    )
    .join("");
  const payNote =
    payType === "full"
      ? `Bayar lunas sekarang <b id=due>${rp(totals.due)}</b> (tanpa sisa saat ambil).`
      : `Bayar DP 20% sekarang <b id=due>${rp(totals.due)}</b>, sisa ${rp(totals.total - totals.due)} dibayar saat ambil.`;
  return `<div class=ov role=dialog aria-modal=true aria-labelledby=checkout-title><form class=md data-f=placeOrder><div class=rowb><h2 id=checkout-title>Keranjang pesanan</h2><button type=button class="btn sec sm" style="margin:0" data-a=closeCart>+ Tambah menu</button></div><div class=cart-list>${listHtml}</div><label for=co-date>Tanggal ambil</label><input id=co-date type=date name=date min=${today()} value="${esc(pickupDate)}" required>${waField}<label>Pilihan pembayaran</label><div class=pay-choice><button type=button class="pay-opt ${payType === "dp" ? "on" : ""}" aria-pressed="${payType === "dp"}" data-a=setPay data-t=dp><b>DP 20%</b><small>${rp(totals.dp)}</small></button><button type=button class="pay-opt ${payType === "full" ? "on" : ""}" aria-pressed="${payType === "full"}" data-a=setPay data-t=full><b>Lunas 100%</b><small>${rp(totals.total)}</small></button></div><p class=pay-summary>Total belanja <b>${rp(totals.total)}</b><br>${payNote}</p><div class=pay-box><p class=pay-title>Informasi pembayaran</p><div class=pay-bank><div><b>${esc(BANK_INFO.bank)} · ${esc(BANK_INFO.number)}</b><small>a.n. ${esc(BANK_INFO.owner)}</small></div><button type=button class="btn sm" data-a=copyRek>Salin</button></div><div class=qris-wrap><img src="img/qris.svg" alt="QRIS Pembayaran Risol Yummy" width=210 height=210><small>Scan QRIS di atas atau transfer ke rekening BCA sebelum mengirim pesanan.</small></div></div><label for=co-proof>Bukti pembayaran</label><input id=co-proof type=file name=proof accept="image/*" ${proofDataUrl ? "" : "required"}><div id=proof-preview class=proof-preview ${proofDataUrl ? "" : "hidden"}><img src="${proofDataUrl ? esc(proofDataUrl) : ""}" alt="Preview bukti pembayaran"></div><div class=g2 style="margin-top:16px"><button type=button class="btn sec" data-a=closeCart>Kembali</button><button class=btn>Kirim pesanan</button></div></form></div>`;
}

acts.setCat = function (d) {
  activeCat = d.c || "Semua";
  render();
};
acts.cartAdd = function (d) {
  const id = +d.id;
  cart[id] = (cart[id] || 0) + 1;
  render();
  const p = db.products.find((x) => x.id === id);
  if (p) toast(`${p.name} ditambahkan ke keranjang.`);
};
acts.cartAddN = function (d) {
  const id = +d.id;
  const n = Math.max(1, +d.n || 1);
  cart[id] = Math.min(10000, (cart[id] || 0) + n);
  render();
  const p = db.products.find((x) => x.id === id);
  if (p) toast(`+${n} ${unitOf(p)} ${p.name} masuk keranjang.`);
};
acts.cartInc = function (d) {
  const id = +d.id;
  cart[id] = Math.min(10000, (cart[id] || 0) + 1);
  render();
};
acts.cartDec = function (d) {
  const id = +d.id;
  const next = (cart[id] || 0) - 1;
  if (next <= 0) {
    delete cart[id];
    if (!getCartItems().length) checkoutOpen = false;
  } else {
    cart[id] = next;
  }
  render();
};
acts.openCart = function () {
  if (!getCartItems().length) return;
  if (!draftDate) draftDate = today();
  checkoutOpen = true;
  render();
};
acts.closeCart = function () {
  checkoutOpen = false;
  render();
};
acts.setPay = function (d) {
  payType = d.t === "full" ? "full" : "dp";
  render();
};
acts.copyRek = async function () {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    await navigator.clipboard.writeText(BANK_INFO.number);
    toast(`Nomor rekening ${BANK_INFO.bank} disalin.`);
  } else {
    toast(`No. Rek ${BANK_INFO.bank}: ${BANK_INFO.number}`);
  }
};
forms.placeOrder = async function (f) {
  const items = getCartItems();
  if (!items.length) throw new Error("Keranjang masih kosong.");
  const paymentProof = proofDataUrl || (await readImageAsDataUrl(f.proof));
  await newOrder({
    items: items.map(({ product, qty }) => ({
      product_id: product.id,
      quantity: qty,
    })),
    date: f.date,
    wa: f.wa ? f.wa.trim() : undefined,
    paymentType: payType,
    paymentProof,
  });
  cart = {};
  checkoutOpen = false;
  payType = "dp";
  draftDate = "";
  draftWa = "";
  proofDataUrl = "";
  view = "status";
  location.hash = "#status";
  render();
  toast("Pesanan & bukti pembayaran terkirim.");
};

document.addEventListener("input", (e) => {
  if (e.target.closest("[data-f=placeOrder]")) {
    if (e.target.name === "date") draftDate = e.target.value;
    if (e.target.name === "wa") draftWa = e.target.value;
  }
});

document.addEventListener("change", (e) => {
  if (e.target.name === "date" && e.target.closest("[data-f=placeOrder]")) {
    draftDate = e.target.value;
  }
  if (e.target.name === "proof" && $("#proof-preview")) {
    const file = e.target.files && e.target.files[0];
    const box = $("#proof-preview");
    const img = box.querySelector("img");
    if (!file) {
      proofDataUrl = "";
      box.hidden = true;
      img.removeAttribute("src");
      return;
    }
    readImageAsDataUrl(file)
      .then((dataUrl) => {
        proofDataUrl = dataUrl;
        img.src = dataUrl;
        box.hidden = false;
      })
      .catch((error) => {
        proofDataUrl = "";
        e.target.value = "";
        box.hidden = true;
        img.removeAttribute("src");
        toast(error.message);
      });
  }
});
