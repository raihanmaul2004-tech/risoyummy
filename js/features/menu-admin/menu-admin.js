// Fitur admin: atur menu (satuan & paketan + foto produk) dan pengaturan toko
let delId = null;
let menuKind = "satuan"; // "satuan" | "paket"
let menuImgDataUrl = "";

VIEWS.menu = function () {
  const isPkg = menuKind === "paket";
  const formFields = isPkg
    ? `<div class=g2><div><label for=m-name>Nama paket</label><input id=m-name name=name required placeholder="Contoh: Paket Risol Mayo"></div><div><label for=m-pcs>Isi per paket (pcs)</label><input id=m-pcs type=number name=packPcs min=2 value=10 required></div></div><label for=m-price>Harga 1 paket (Rp)</label><input id=m-price type=number name=price min=1 required placeholder="Contoh: 19000"><input type=hidden name=cat value="Paket">`
    : `<div class=g2><div><label for=m-name>Nama menu</label><input id=m-name name=name required placeholder="Contoh: Risol Mayo"></div><div><label for=m-price>Harga per pcs (Rp)</label><input id=m-price type=number name=price min=1 required placeholder="Contoh: 2000"></div></div><label for=m-cat>Kategori</label><input id=m-cat name=cat list=cat-presets required placeholder="Favorit, Tradisional, Manis"><datalist id=cat-presets><option value="Favorit"><option value="Tradisional"><option value="Manis"></datalist>`;

  return (
    `<div class=page-head><h1>Atur menu & toko</h1><p class=mu>Kelola daftar menu satuan atau paketan, nomor WhatsApp konfirmasi, dan akun admin.</p></div>` +
    `<form class=card data-f=addProduct><h3>Tambah menu baru</h3><div class=period-tabs role=group aria-label="Jenis menu" style="margin:10px 0 12px"><button type=button class="${!isPkg ? "on" : ""}" aria-pressed="${!isPkg}" data-a=setMenuKind data-k=satuan>Satuan (per pcs)</button><button type=button class="${isPkg ? "on" : ""}" aria-pressed="${isPkg}" data-a=setMenuKind data-k=paket>Paketan (isi banyak)</button></div>${formFields}<label for=m-desc>Deskripsi singkat</label><textarea id=m-desc name=desc rows=2 placeholder="${isPkg ? "Contoh: Isi 10 pcs hangat, cocok untuk arisan atau kumpul keluarga." : "Contoh: Risol crispy isi smoked beef, telur, dan saus mayones."}"></textarea><label for=m-img>Foto produk (opsional)</label><input id=m-img type=file name=image accept="image/*"><div id=m-img-preview class=proof-preview ${menuImgDataUrl ? "" : "hidden"}><img src="${menuImgDataUrl ? esc(menuImgDataUrl) : ""}" alt="Preview foto produk"></div><button class=btn style="margin-top:14px">${isPkg ? "Tambah menu paket" : "Tambah menu satuan"}</button></form>` +
    `<div class=section-head><h2>Menu saat ini</h2><small>${db.products.length} menu</small></div>` +
    (db.products
      .map(
        (p) =>
          `<div class=card><div class=rowb style="align-items:center"><div class=menu-item><img class=menu-thumb src="${esc(productImage(p))}" alt="${esc(p.name)}" width=52 height=52 loading=lazy><div><b>${esc(p.name)}</b><br><span class=mu>${rp(p.price)} · ${esc(p.cat)}</span></div></div>${delId === p.id ? `<div class=btn-row><button type=button class="btn dn sm" data-a=del data-id=${p.id}>Ya, hapus</button><button type=button class="btn sec sm" data-a=no>Batal</button></div>` : `<button type=button class="btn dn sm" data-a=askdel data-id=${p.id}>Hapus</button>`}</div></div>`,
      )
      .join("") || empty("Menu masih kosong.")) +
    `<div class=section-head><h2>Pengaturan toko</h2></div>` +
    `<details class="card fold"><summary>Nomor WhatsApp toko (${esc(db.wa)})</summary><form data-f=setWA><label for=s-wa>Nomor WhatsApp toko (08... atau 62...)</label><input id=s-wa name=wa value="${esc(db.wa)}" inputmode=tel required><button class="btn sec" style="margin-top:12px">Simpan nomor</button></form></details>` +
    `<details class="card fold"><summary>Ganti password admin</summary><form data-f=changePassword><label for=pw-cur>Password saat ini</label><input id=pw-cur type=password name=currentPassword required autocomplete=current-password><label for=pw-new>Password baru (minimal 8 karakter)</label><input id=pw-new type=password name=newPassword minlength=8 required autocomplete=new-password><label for=pw-cnf>Ulangi password baru</label><input id=pw-cnf type=password name=confirmPassword minlength=8 required autocomplete=new-password><button class="btn sec" style="margin-top:12px">Ganti password</button></form></details>`
  );
};
acts.setMenuKind = function (d) {
  menuKind = d.k === "paket" ? "paket" : "satuan";
  render();
};
forms.addProduct = async function (f) {
  let name = f.name.trim();
  const cat = menuKind === "paket" ? "Paket" : f.cat.trim();
  if (menuKind === "paket") {
    const pcs = Math.max(2, +f.packPcs || 10);
    if (!/\bpcs\b/i.test(name)) name = `${name} (${pcs} pcs)`;
  }
  const image = menuImgDataUrl || (f.image && f.image.size ? await readImageAsDataUrl(f.image, 800) : null);
  await apiRequest("product-create", {
    name,
    price: +f.price,
    cat,
    desc: f.desc.trim(),
    image,
  });
  menuImgDataUrl = "";
  await refreshData();
  render();
  toast(menuKind === "paket" ? "Menu paket ditambahkan." : "Menu ditambahkan.");
};
forms.setWA = async function (f) {
  await apiRequest("settings-wa", { wa: f.wa });
  await refreshData();
  render();
  toast("Nomor WhatsApp disimpan.");
};
forms.changePassword = async function (f) {
  if (f.newPassword !== f.confirmPassword) {
    throw new Error("Konfirmasi password baru tidak sama.");
  }
  await apiRequest("password-change", {
    current_password: f.currentPassword,
    new_password: f.newPassword,
  });
  render();
  toast("Password admin berhasil diganti.");
};
acts.askdel = function (d) {
  delId = +d.id;
  render();
};
acts.no = function () {
  delId = null;
  render();
};
acts.del = async function (d) {
  await apiRequest("product-delete", { id: +d.id });
  await refreshData();
  delId = null;
  render();
  toast("Menu dihapus.");
};

document.addEventListener("change", (e) => {
  if (e.target && e.target.id === "m-img" && $("#m-img-preview")) {
    const file = e.target.files && e.target.files[0];
    const box = $("#m-img-preview");
    const img = box.querySelector("img");
    if (!file) {
      menuImgDataUrl = "";
      box.hidden = true;
      img.removeAttribute("src");
      return;
    }
    readImageAsDataUrl(file, 800)
      .then((dataUrl) => {
        menuImgDataUrl = dataUrl;
        img.src = dataUrl;
        box.hidden = false;
      })
      .catch((error) => {
        menuImgDataUrl = "";
        e.target.value = "";
        box.hidden = true;
        img.removeAttribute("src");
        toast(error.message);
      });
  }
});
