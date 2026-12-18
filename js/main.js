// Titik mulai (dimuat paling akhir)
refreshData()
  .then(render)
  .catch((error) => {
    $("#app").innerHTML =
      `<main><div class=card role=alert><b>Database tidak dapat diakses.</b><p>${esc(error.message)}</p><p>Jalankan Apache dan MySQL di XAMPP, lalu buka web melalui <code>http://localhost/</code>.</p></div></main>`;
  });
