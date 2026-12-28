// Íconos de línea (estilo Lucide, 24x24, stroke = currentColor).
// Se inyectan con {@html}; el tamaño lo define el CSS del contenedor.

const svg = (body: string, sw = 1.75): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  folder: svg('<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2 2.2h8.8A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>'),
  folderPlus: svg('<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2 2.2h8.8A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M12 11v6M9 14h6"/>'),
  compose: svg('<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8l-3.6.8.8-3.6z"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  sidebar: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  x: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
  maximize: svg('<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>'),
  minimize: svg('<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>'),
  splitRight: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/>'),
  splitDown: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 12h18"/>'),
  terminal: svg('<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7.5 9.5 3 2.5-3 2.5M13 15h4"/>'),
  branch: svg('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="8" r="2.2"/><path d="M6 8.2v7.6M18 10.2c0 4-4.5 3.5-10.4 6.4"/>'),
  chevronDown: svg('<path d="m6 9 6 6 6-6"/>'),
  chevronRight: svg('<path d="m9 6 6 6-6 6"/>'),
  archive: svg('<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>'),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  files: svg('<path d="M4 5h5l1.5 1.5H20v4H4z"/><path d="M4 10.5V19h16v-8.5"/>'),
  chart: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  shield: svg('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6z"/>'),
  shieldOff: svg('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6z"/><path d="m3 3 18 18"/>'),
  arrowUp: svg('<path d="M12 19V5M6 11l6-6 6 6"/>', 2),
  tab: svg('<path d="M4 12h12M12 8l4 4-4 4M20 6v12"/>'),
  bell: svg('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9M10 20a2.2 2.2 0 0 0 4 0"/>'),
  bellOff: svg('<path d="M8.6 4.1A6 6 0 0 1 18 9c0 2.4.4 4 .9 5.100M16 16H3.500S6 15 6 9c0-.6.1-1.200.3-1.700M10 20a2.200 2.200 0 0 0 4 0M3 3l18 18"/>'),
  more: svg('<path d="M5 12h.01M12 12h.01M19 12h.01"/>', 2.6),
  settings: svg('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  layers: svg('<path d="m12 3 9 5-9 5-9-5zM3.500 12.500 12 17l8.500-4.500M3.500 16.500 12 21l8.500-4.500"/>'),
  check: svg('<path d="m5 12 4.5 4.5L19 7"/>', 2),
  winMin: svg('<path d="M5 12h14"/>', 1.4),
  winMax: svg('<rect x="5" y="5" width="14" height="14" rx="1.5"/>', 1.4),
  winClose: svg('<path d="M6 6l12 12M18 6 6 18"/>', 1.4),
};

/** Spinner de "Working": arco que gira con CSS (.spin). */
export const SPINNER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8" opacity="0.22"/><path d="M20 12a8 8 0 0 0-8-8"/></svg>`;
