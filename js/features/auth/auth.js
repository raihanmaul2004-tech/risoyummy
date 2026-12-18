// Fitur: masuk, daftar, masuk dengan Google, keluar
let mode = "masuk",
  err = "",
  googleLoading = false;

let fbAuthPromise = null;
async function getFirebaseAuth() {
  if (fbAuthPromise) return fbAuthPromise;
  fbAuthPromise = (async () => {
    const res = await fetch("firebase-applet-config.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Konfigurasi Firebase tidak ditemukan.");
    const config = await res.json();
    const [{ initializeApp, getApps, getApp }, authMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js"),
    ]);
    const app = getApps().length ? getApp() : initializeApp(config);
    const auth = authMod.getAuth(app);
    return { auth, authMod };
  })();
  try {
    return await fbAuthPromise;
  } catch (e) {
    fbAuthPromise = null;
    throw e;
  }
}

const GOOGLE_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.9-5H1.1v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.1 14.2A7.2 7.2 0 0 1 4.7 12c0-.8.1-1.5.4-2.2V6.7H1.1A12 12 0 0 0 0 12c0 1.9.5 3.8 1.1 5.3l4-3.1Z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0A12 12 0 0 0 1.1 6.7l4 3.1c1-2.9 3.7-5 6.9-5Z"/></svg>`;

function authHTML() {
  const googleBtn = `<div class=auth-sep>atau</div><button type=button class="btn google" data-a=googleLogin ${googleLoading ? "disabled" : ""}>${GOOGLE_ICON}<span>${googleLoading ? "Menghubungkan Google..." : "Masuk dengan Google"}</span></button>`;
  return (
    `<main class=auth-wrap><section class=auth aria-label="Autentikasi akun"><div class=auth-head><h1 class=brand>Risol Yummy</h1><p class=mu>Risol buatan rumah. Pesan lewat HP, pantau status pesanan di web.</p></div><div class=tabs role=tablist><button type=button role=tab aria-selected="${mode === "masuk"}" data-a=tab data-m=masuk class="${mode === "masuk" ? "on" : ""}">Masuk</button><button type=button role=tab aria-selected="${mode === "daftar"}" data-a=tab data-m=daftar class="${mode === "daftar" ? "on" : ""}">Daftar</button></div>${err ? `<div class=err role=alert>${esc(err)}</div>` : ""}` +
    (mode === "masuk"
      ? `<form data-f=login><label for=login-u>Username</label><input id=login-u name=username required autocapitalize=none autocomplete=username><label for=login-p>Password</label><input id=login-p type=password name=password required autocomplete=current-password><button class=btn style="margin-top:16px">Masuk</button></form>${googleBtn}`
      : `<form data-f=register><label for=reg-n>Nama lengkap</label><input id=reg-n name=name required autocomplete=name><label for=reg-wa>Nomor WhatsApp</label><input id=reg-wa name=wa inputmode=tel required autocomplete=tel placeholder="08xxxxxxxxxx"><label for=reg-u>Username</label><input id=reg-u name=username required minlength=3 autocapitalize=none autocomplete=username><label for=reg-p>Password (minimal 8 karakter)</label><input id=reg-p type=password name=password required minlength=8 autocomplete=new-password><button class=btn style="margin-top:16px">Daftar sekarang</button></form>${googleBtn}`) +
    `</section></main>`
  );
}
acts.tab = function (d) {
  mode = d.m;
  err = "";
  render();
};
acts.googleLogin = async function () {
  if (googleLoading) return;
  googleLoading = true;
  err = "";
  render();
  try {
    const { auth, authMod } = await getFirebaseAuth();
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const cred = await authMod.signInWithPopup(auth, provider);
    const idToken = await cred.user.getIdToken();
    await apiRequest("google-login", { id_token: idToken });
    await refreshData();
    err = "";
    view = "";
    location.hash = "";
    render();
  } catch (e) {
    const code = e && e.code;
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      err = "Login Google dibatalkan.";
    } else if (code === "auth/popup-blocked") {
      err = "Popup login diblokir browser. Izinkan popup lalu coba lagi.";
    } else {
      err = (e && e.message) || "Login Google gagal.";
    }
    render();
  } finally {
    googleLoading = false;
  }
};
acts.logout = async function () {
  await apiRequest("logout", {});
  if (fbAuthPromise) {
    try {
      const { auth, authMod } = await fbAuthPromise;
      await authMod.signOut(auth);
    } catch {}
  }
  await refreshData();
  view = "";
  mode = "masuk";
  location.hash = "";
  render();
};
forms.login = async function (f) {
  try {
    await apiRequest("login", {
      username: f.username.trim().toLowerCase(),
      password: f.password,
    });
    await refreshData();
    err = "";
    view = "";
    location.hash = "";
    render();
  } catch (e) {
    err = e.message;
    render();
  }
};
forms.register = async function (f) {
  try {
    await apiRequest("register", {
      username: f.username.trim().toLowerCase(),
      password: f.password,
      name: f.name.trim(),
      wa: f.wa.trim(),
    });
    await refreshData();
    err = "";
    view = "";
    location.hash = "";
    render();
  } catch (e) {
    err = e.message;
    render();
  }
};
