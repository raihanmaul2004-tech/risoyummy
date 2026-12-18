// Fitur admin: atur menu dan nomor WhatsApp toko
let delId = null;
VIEWS.menu = function () {
  return (
    `<div class=page-head><h1>Atur menu & toko</h1><p class=mu>Kelola daftar menu, nomor WhatsApp konfirmasi, dan keamanan akun admin.</p></div>` +
    `<form class=card data-f=addProduct><h3>Tambah menu baru</h3><p class=mu style="font-size:14px;margin:4px 0 10px">Untuk menu paketan, pilih kategori <b>Paket</b> dan tulis isinya di nama menu (contoh: <i>Paket Risol Mayo 10 pcs</i>).</p><div class=g2><div><label for=m-name>Nama menu</label><input id=m-name name=name required placeholder="Contoh: Paket Risol Mayo (10 pcs)"></div><div><label for=m-price>Harga (Rp)</label><input id=m-price type=number name=price min=1 required placeholder="Contoh: 19000"></div></div><label for=m-cat>Kategori</label><input id=m-cat name=cat list=cat-presets required placeholder="Paket, Favorit, Tradisional, Manis"><datalist id=cat-presets><option value="Paket"><option value="Favorit"><option value="Tradisional"><option value="Manis"></datalist><label for=m-desc>Deskripsi singkat</label><textarea id=m-desc name=desc rows=2 placeholder="Contoh: Isi 10 pcs Risol Mayo hangat, cocok untuk arisan atau kumpul keluarga."></textarea><button class=btn style="margin-top:14px">Tambah menu</button></form>` +
    `<div class=section-head><h2>Menu saat ini</h2><small>${db.products.length} menu</small></div>` +
    (db.products
      .map(
        (p) =>
          `<div class=card><div class=rowb><div><b>${esc(p.name)}</b><br><span class=mu>${rp(p.price)} · ${esc(p.cat)}</span></div>${delId === p.id ? `<div class=btn-row><button type=button class="btn dn sm" data-a=del data-id=${p.id}>Ya, hapus</button><button type=button class="btn sec sm" data-a=no>Batal</button></div>` : `<button type=button class="btn dn sm" data-a=askdel data-id=${p.id}>Hapus</button>`}</div></div>`,
      )
      .join("") || empty("Menu masih kosong.")) +
    `<div class=section-head><h2>Pengaturan toko</h2></div>` +
    `<details class="card fold"><summary>Nomor WhatsApp toko (${esc(db.wa)})</summary><form data-f=setWA><label for=s-wa>Nomor WhatsApp toko (08... atau 62...)</label><input id=s-wa name=wa value="${esc(db.wa)}" inputmode=tel required><button class="btn sec" style="margin-top:12px">Simpan nomor</button></form></details>` +
    `<details class="card fold"><summary>Ganti password admin</summary><form data-f=changePassword><label for=pw-cur>Password saat ini</label><input id=pw-cur type=password name=currentPassword required autocomplete=current-password><label for=pw-new>Password baru (minimal 8 karakter)</label><input id=pw-new type=password name=newPassword minlength=8 required autocomplete=new-password><label for=pw-cnf>Ulangi password baru</label><input id=pw-cnf type=password name=confirmPassword minlength=8 required autocomplete=new-password><button class="btn sec" style="margin-top:12px">Ganti password</button></form></details>`
  );
};
forms.addProduct = async function (f) {
  await apiRequest("product-create", {
    name: f.name.trim(),
    price: +f.price,
    cat: f.cat.trim(),
    desc: f.desc.trim(),
  });
  await refreshData();
  render();
  toast("Menu ditambahkan.");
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
