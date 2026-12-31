// O projeto que aparece dentro das telas do Muza: o mesmo de example/, para comparar com o canvas de verdade.
// Uma tela tem a foto do claro e a do escuro; um componente mostra os dois temas lado a lado.
const wide = (src, dark, height) => ({ name: "Desktop", width: 1440, height, src, dark });
const small = (src, dark, height) => ({ name: "Mobile", width: 390, height, src, dark });
const pair = (name, width, height, src, dark) => [{ name, width, height, src, theme: "light" }, { name, width, height, src: dark, theme: "dark" }];
export const OVERVIEW = { id: "overview", name: "Início", state: "approved", ports: [wide("../photo-overview-1440.jpg", "../photo-dark-overview-1440.jpg", 984), small("../photo-overview-390.jpg", "../photo-dark-overview-390.jpg", 1173)] };
export const MENU = { id: "menu", name: "Menu aberto", state: "approved", only: "Mobile", ports: [small("../photo-menu-390.jpg", "../photo-dark-menu-390.jpg", 1394)] };
export const BILLS = { id: "bills", name: "Contas primeiro", state: "draft", ports: [wide("../photo-bills-1440.jpg", "../photo-dark-bills-1440.jpg", 1107), small("../photo-bills-390.jpg", "../photo-dark-bills-390.jpg", 1169)] };
export const FORM = { id: "form", name: "Formulário", state: "draft", ports: [wide("../photo-form-1440.jpg", "../photo-dark-form-1440.jpg", 800), small("../photo-form-390.jpg", "../photo-dark-form-390.jpg", 916)] };
export const DONE = { id: "done", name: "Enviado", state: "draft", ports: [wide("../photo-done-1440.jpg", "../photo-dark-done-1440.jpg", 800), small("../photo-done-390.jpg", "../photo-dark-done-390.jpg", 844)] };
export const TOKENS = { id: "tokens", name: "Fundamentos", kind: "component", state: "approved", menu: false, ports: [{ name: "Desktop", width: 1080, height: 2409, src: "../photo-tokens-1080.jpg" }, { name: "Mobile", width: 390, height: 3604, src: "../photo-tokens-390.jpg" }] };
export const AMOUNT = { id: "amount", name: "Valor", kind: "component", state: "draft", uses: "Usado em 5 telas", ports: [...pair("Desktop", 1080, 328, "../photo-amount-1080.jpg", "../photo-dark-amount-1080.jpg"), ...pair("Mobile", 390, 379, "../photo-amount-390.jpg", "../photo-dark-amount-390.jpg")] };
export const BUTTON = { id: "button", name: "Botão", kind: "component", state: "approved", ports: [...pair("Desktop", 1080, 510, "../photo-button-1080.jpg", "../photo-dark-button-1080.jpg"), ...pair("Mobile", 390, 933, "../photo-button-390.jpg", "../photo-dark-button-390.jpg")] };

const BOARDS = [
  { id: "new-home", kind: "proposal", name: "Início, contas primeiro", state: "draft", title: "Em aberto", open: 2 },
  { id: "home", kind: "screens", name: "Home", state: "approved", audit: 2 },
  { id: "send", kind: "screens", name: "Enviar dinheiro", state: "draft", open: 1 },
  { id: "principles", kind: "system", name: "Princípios", state: "draft", title: "1 em rascunho" },
  { id: "tokens", kind: "system", name: "Fundamentos", state: "approved" },
  { id: "amount", kind: "system", name: "Valor", state: "draft" },
  { id: "button", kind: "system", name: "Botão", state: "approved" },
  { id: "field", kind: "system", name: "Campo de texto", state: "approved" },
  { id: "payment", kind: "system", name: "Pagamento", state: "approved" },
];
// A lateral do projeto, com o que muda em uma tela: project({ home: { audit: 0 } }, [mais boards]).
export const project = (changes = {}, others = [], rest = {}) => ({ name: "halden", boards: [...others, ...BOARDS.map((b) => ({ ...b, ...changes[b.id] }))], ...rest });
export const home = (changes = {}) => ({ id: "home", screens: [{ ...OVERVIEW, audit: 2, ...changes }, MENU] });
export const send = (changes = {}) => ({ id: "send", screens: [{ ...FORM, ...changes }, DONE] });

// Onde estão alguns elementos, nas medidas de cada tela.
export const AT = {
  sendButton: { frame: "overview@Desktop", x: 1097, y: 225, width: 138, height: 48 },
  payments: { frame: "overview@Desktop", x: 64, y: 621, width: 759, height: 298 },
  chart: { frame: "overview@Desktop", x: 64, y: 297, width: 1312, height: 248 },
  menuButton: { frame: "overview@Mobile", x: 336, y: 10, width: 44, height: 44 },
  summary: { frame: "form@Desktop", x: 900, y: 127, width: 340, height: 235 },
  account: { frame: "form@Desktop", x: 200, y: 409, width: 628, height: 75 },
  message: { frame: "form@Desktop", x: 200, y: 508, width: 628, height: 75 },
};
export const point = (at, x, y) => ({ frame: at.frame, x: at.x + at.width * x, y: at.y + at.height * y });
export const TALK = [
  { by: "user", at: "28 de dez., 13:00", text: "Mostre também quanto sobra depois das contas." },
  { by: "agent", at: "28 de dez., 13:05", text: "O resumo agora tem uma linha com o saldo depois das contas de janeiro. Ela fica vermelha quando não sobra." },
];
