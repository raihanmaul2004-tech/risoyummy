// Sesi login dikelola oleh cookie PHP.
let meName = null;
function setMe(u) {
  meName = u ? u.u : null;
  db.users = u ? [u] : [];
}
const user = () => db.users[0] || null;
