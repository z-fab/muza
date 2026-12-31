// Os ícones e o logo. Nenhuma tela desenha um ícone por conta própria: ela pede aqui, pelo nome.
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const ICONS = {
  out: '<path d="M4 8h8"/>', in: '<path d="M4 8h8M8 4v8"/>', fit: '<path d="M3 6V3h3M13 6V3h-3M3 10v3h3M13 10v3h-3"/>', side: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M6.5 3v10"/>', close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  copy: '<rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5"/><path d="M10.5 3H4.5A1.5 1.5 0 0 0 3 4.5v6"/>',
  sun: '<circle cx="8" cy="8" r="2.5"/><path d="M8 2v1.5M8 12.5V14M2 8h1.5M12.5 8H14M3.8 3.8l1 1M11.2 11.2l1 1M3.8 12.2l1-1M11.2 4.8l1-1"/>', moon: '<path d="M12.5 9.5A5 5 0 0 1 6.5 3.5a5 5 0 1 0 6 6z"/>',
  move: '<path d="M3.5 2.5l9 4.2-3.9 1.3-1.4 3.9z"/>', comment: '<path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z"/>', use: '<path d="M5.5 3.5l6.5 4.5-6.5 4.5z"/>',
  shade: '<circle cx="8" cy="8" r="5.5"/><path d="M8 2.5a5.5 5.5 0 0 1 0 11z" fill="currentColor"/>', next: '<path d="M6 4l4 4-4 4"/>', screens: '<rect x="2" y="3" width="8" height="10" rx="1.5"/><rect x="12" y="6" width="2.5" height="7" rx="1"/>', system: '<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><circle cx="11.2" cy="4.8" r="2.3"/><path d="M4.8 9.3l2.4 4.2H2.4z"/><rect x="9" y="9.2" width="4.5" height="4.3" rx="1"/>', keys: '<rect x="1.5" y="4" width="13" height="8.5" rx="1.5"/><path d="M4 6.8h.1M6.7 6.8h.1M9.3 6.8h.1M12 6.8h.1M5 9.8h6"/>',
  proposals: '<path d="M5.8 11.2C5.6 9.6 3.8 8.9 3.8 6.2a4.2 4.2 0 0 1 8.4 0c0 2.7-1.8 3.4-2 5zM6.3 13.8h3.4"/>', done: '<circle cx="8" cy="8" r="5.7"/><path d="M5.6 8.2l1.7 1.7 3.1-3.6"/>', undo: '<path d="M3 6.5h6.5a3.5 3.5 0 0 1 0 7H6M5.5 4L3 6.5 5.5 9"/>',
  folder: '<path d="M2 4.5a1 1 0 0 1 1-1h3.2l1.5 1.7H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>', folderOpen: '<path d="M2.3 12.6V4.5a1 1 0 0 1 1-1h3l1.5 1.7h4.4a1 1 0 0 1 1 1v1M2.5 13l1.8-5.3H15L13.2 13z"/>',
  fold: '<path d="M6 3.5l4.5 4.5L6 12.5"/>', archive: '<path d="M2.5 3h11v3h-11zM3.5 6v7h9V6M6.5 8.8h3"/>',
  more: '<path d="M3.5 8h.1M8 8h.1M12.5 8h.1" stroke-width="2.2"/>', screen: '<rect x="2.5" y="3" width="11" height="10" rx="1.5"/><path d="M2.5 6h11"/>',
  desktop: '<rect x="2" y="3" width="12" height="8" rx="1.2"/><path d="M8 11v2.2M5.5 13.2h5"/>', tablet: '<rect x="3" y="2" width="10" height="12" rx="1.4"/><path d="M7.4 11.8h1.2"/>', phone: '<rect x="4.8" y="2" width="6.4" height="12" rx="1.4"/><path d="M7.4 11.8h1.2"/>',
  list: '<path d="M3 4h10M3 8h10M3 12h6"/>', ok: '<path d="M3.5 8.5l3 3 6-7"/>', repeat: '<path d="M12.5 8a4.5 4.5 0 1 1-1.4-3.2M12.6 2.6v2.6H10"/>', search: '<circle cx="7" cy="7" r="3.5"/><path d="M10 10l3 3"/>',
  talk: '<path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z"/><path d="M8 5.3v3.4M6.3 7h3.4"/>',
  edit: '<path d="M3 13l.7-3L10.8 2.9l2.3 2.3L6 12.3z"/><path d="M9.3 4.4l2.3 2.3"/>', doneTalk: '<path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z"/><path d="M5.9 7l1.5 1.5 2.8-3"/>',
  drop: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/>', back: '<path d="M9.5 3.5L5 8l4.5 4.5"/>', down: '<path d="M4 6l4 4 4-4"/>',
  notes: '<path d="M4 2.5h5.5l2.5 2.5v8.5H4z"/><path d="M6 8h4M6 10.5h4"/>', alert: '<path d="M8 3l5.5 9.5h-11z"/><path d="M8 7v2.5M8 11v.2"/>', slow: '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3l2 1.5"/>',
};
export const icon = (name) => `<svg viewBox="0 0 16 16" aria-hidden="true">${ICONS[name]}</svg>`;
export const deviceOf = (width) => (width < 600 ? "phone" : width < 1000 ? "tablet" : "desktop");
// O logo na lateral, com a cor do texto.
export const LOGO = '<svg viewBox="0 0 160 160" aria-hidden="true"><rect width="160" height="160" rx="36" fill="#e9c65f"/><path fill-rule="evenodd" d="M31 129V80A49 49 0 1 1 80 129ZM53 78A29 29 0 1 0 111 78A29 29 0 1 0 53 78Z" fill="#171614"/><circle cx="91" cy="69" r="13" fill="#171614"/></svg>';
// O logo ao lado do nome da Muza, a pessoa ao lado do nome do usuário e o olho dos pinos do que mudou.
export const MUZA = '<svg class="muza" aria-hidden="true" viewBox="0 0 160 160"><rect width="160" height="160" rx="36" fill="#e9c65f"/><path fill-rule="evenodd" d="M31 129V80A49 49 0 1 1 80 129ZM53 78A29 29 0 1 0 111 78A29 29 0 1 0 53 78Z" fill="#171614"/><circle cx="91" cy="69" r="13" fill="#171614"/></svg>';
export const YOU = '<svg class="you" aria-hidden="true" viewBox="0 0 16 16"><rect width="16" height="16" rx="3.6"/><path d="M8 3.2a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8ZM3.4 12.8c0-2.2 2-3.6 4.6-3.6s4.6 1.4 4.6 3.6Z"/></svg>';
export const EYE = '<svg aria-hidden="true" viewBox="31 31 98 98"><circle class="eye" cx="82" cy="78" r="31"/><circle class="pupil" cx="82" cy="78" r="15"/></svg>';
