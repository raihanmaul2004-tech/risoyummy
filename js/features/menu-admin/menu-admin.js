// Fitur admin: atur menu dan nomor WhatsApp toko
let delId = null;
VIEWS.menu = function () {
  return (
    `<h2>Atur menu</h2><form class=card data-f=addProduct><label>Nama menu</label><input name=name required><label>Harga (Rp)</label><input type=number name=price min=1 required><label>Kategori</label><input name=cat required placeholder="Favorit, Tradisional, Manis"><label>Deskripsi singkat</label><textarea name=desc rows=2></textarea><button class=btn style="margin-top:14px">Tambah menu</button></form><form class=card data-f=setWA><label>Nomor WhatsApp toko (08... atau 62...)</label><input name=wa value="${esc(db.wa)}" inputmode=tel required><button class="btn sec">Simpan nomor</button></form><h3>Ganti password admin</h3><form class=card data-f=changePassword><label>Password saat ini</label><input type=password name=currentPassword required><label>Password baru (minimal 8 karakter)</label><input type=password name=newPassword minlength=8 required><label>Ulangi password baru</label><input type=password name=confirmPassword minlength=8 required><button class="btn sec">Ganti password</button></form><h3 style="margin:16px 0 8px">Menu saat ini</h3>` +
    (db.products
      .map(
        (p) =>
          `<div class=card><div class=rowb><div><b>${esc(p.name)}</b><br><span class=mu>${rp(p.price)}, ${esc(p.cat)}</span></div>${delId === p.id ? `<div style="display:flex;gap:6px"><button class="btn dn sm" style="background:var(--bdb);color:var(--bd);margin:0" data-a=del data-id=${p.id}>Ya, hapus</button><button class="btn sec sm" style="color:var(--ink);margin:0" data-a=no>Batal</button></div>` : `<button class="btn dn sm" style="background:var(--bdb);color:var(--bd);margin:0" data-a=askdel data-id=${p.id}>Hapus</button>`}</div></div>`,
      )
      .join("") || empty("Menu kosong."))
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
