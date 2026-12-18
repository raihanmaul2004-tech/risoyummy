// Data aplikasi dimuat dari API PHP yang terhubung ke MySQL.
let db = {
  wa: "6285882077754",
  users: [],
  products: [],
  orders: [],
  tx: [],
};

async function apiRequest(action, data) {
  const options = data === undefined
    ? { credentials: "same-origin" }
    : {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      };
  const response = await fetch(`api/index.php?action=${encodeURIComponent(action)}`, options);
  let result;
  try {
    result = await response.json();
  } catch (error) {
    throw new Error("Respons server tidak valid. Pastikan server berjalan lalu muat ulang halaman.");
  }
  if (!response.ok) throw new Error(result.error || "Permintaan gagal.");
  return result;
}

async function refreshData() {
  const result = await apiRequest("bootstrap");
  db = result.db;
  setMe(result.user);
}
