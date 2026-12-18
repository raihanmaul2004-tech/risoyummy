// Daftar menu per peran: [id halaman, ikon SVG, label]
const ICON_ATTRS = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const ICONS = {
  dash: `<svg ${ICON_ATTRS}><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>`,
  pesanan: `<svg ${ICON_ATTRS}><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>`,
  dapur: `<svg ${ICON_ATTRS}><path d="M12 3c.5 2.5 3.5 4 3.5 7.5a3.5 3.5 0 1 1-7 0c0-1.6.7-3 1.7-4.1C10.9 5.5 11.7 4.4 12 3Z"/><path d="M5 20h14"/></svg>`,
  uang: `<svg ${ICON_ATTRS}><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M16 12h.01"/><circle cx="10" cy="12" r="2.2"/></svg>`,
  menu: `<svg ${ICON_ATTRS}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>`,
  katalog: `<svg ${ICON_ATTRS}><path d="M6 7h12l-1 13H7L6 7Z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>`,
  status: `<svg ${ICON_ATTRS}><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z"/><path d="M9 8h6M9 12h6"/></svg>`,
};

const NAV = {
  admin: [
    ["dash", ICONS.dash, "Beranda"],
    ["pesanan", ICONS.pesanan, "Pesanan"],
    ["dapur", ICONS.dapur, "Dapur"],
    ["uang", ICONS.uang, "Uang"],
    ["menu", ICONS.menu, "Menu"],
  ],
  user: [
    ["katalog", ICONS.katalog, "Menu"],
    ["status", ICONS.status, "Pesanan saya"],
  ],
};
