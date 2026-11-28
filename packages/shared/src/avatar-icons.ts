/**
 * Line icons for people and groups, drawn in the same style as the app icons
 * (16×16 grid, 1.7 stroke, round ends). No emoji in the interface (docs/03-DESIGN.md).
 * The key is what the API stores; the label is read by screen readers.
 */
export const AVATAR_ICONS = {
  // People
  sol: { label: 'Sol', path: 'M8 5.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6ZM8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1' },
  lua: { label: 'Lua', path: 'M13 10.2A5.6 5.6 0 0 1 5.8 3 5.6 5.6 0 1 0 13 10.2Z' },
  estrela: { label: 'Estrela', path: 'M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.2L8 11.5l-3.8 2 .7-4.2-3.1-3 4.3-.6L8 1.8Z' },
  raio: { label: 'Raio', path: 'M9.2 1.5 3.5 9H8l-1.2 5.5L12.5 7H8l1.2-5.5Z' },
  folha: { label: 'Folha', path: 'M2.5 13.5C2.5 7 6.5 3 13.5 2.5 13 9.5 9 13.5 2.5 13.5ZM2.5 13.5l6.5-6.5' },
  flor: { label: 'Flor', path: 'M8 2.5a2 2 0 0 1 0 4 2 2 0 0 1 0-4ZM8 9.5a2 2 0 0 1 0 4 2 2 0 0 1 0-4ZM2.5 8a2 2 0 0 1 4 0 2 2 0 0 1-4 0ZM9.5 8a2 2 0 0 1 4 0 2 2 0 0 1-4 0Z' },
  gato: { label: 'Gato', path: 'M3 7V2.5l3 2.3h4l3-2.3V7a5 5 0 0 1-10 0ZM6 8.3h.01M10 8.3h.01M7.2 10.4h1.6' },
  urso: { label: 'Urso', path: 'M8 4.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM4.4 5.7a1.9 1.9 0 1 1 2.3-2.4M11.6 5.7a1.9 1.9 0 1 0-2.3-2.4M6.4 8.4h.01M9.6 8.4h.01M7.2 10.6 8 11.2l.8-.6' },
  peixe: { label: 'Peixe', path: 'M1.5 8C4 4.5 9 4.5 11.5 8 9 11.5 4 11.5 1.5 8ZM11.5 8l3-2.5v5L11.5 8ZM5 7.4h.01' },
  cacto: { label: 'Cacto', path: 'M6.5 14V3.5a1.5 1.5 0 0 1 3 0V14M6.5 9H5A1.5 1.5 0 0 1 3.5 7.5V6M9.5 7.5H11a1.5 1.5 0 0 0 1.5-1.5V4.5M3.5 14h9' },
  ondas: { label: 'Ondas', path: 'M1.5 6c1.6-1.4 3.2-1.4 4.4 0s2.8 1.4 4.2 0 2.8-1.4 4.4 0M1.5 10.5c1.6-1.4 3.2-1.4 4.4 0s2.8 1.4 4.2 0 2.8-1.4 4.4 0' },
  montanha: { label: 'Montanha', path: 'M1.5 13.5 6 5l2.5 4.5L10.5 7l4 6.5h-13ZM4.6 7.7 6 9l1.2-1' },
  jogo: { label: 'Videogame', path: 'M4.6 4.5h6.8a3 3 0 0 1 3 3.2l-.3 3.4a1.7 1.7 0 0 1-3 1L9.6 10.5H6.4L5 12.1a1.7 1.7 0 0 1-3-1l-.3-3.4a3 3 0 0 1 3-3.2ZM4.9 6.8v2.4M3.7 8h2.4M10.6 7.4h.01M12 8.8h.01' },
  cafe: { label: 'Café', path: 'M2.5 6h9v4a3.5 3.5 0 0 1-3.5 3.5H6A3.5 3.5 0 0 1 2.5 10V6ZM11.5 7h1a1.8 1.8 0 0 1 0 3.6h-1.1M5 1.8v2M8 1.8v2' },
  foguete: { label: 'Foguete', path: 'M8 1.5c2.5 1.6 3.6 4.4 3 8H5c-.6-3.6.5-6.4 3-8ZM5 9.5 3 12h3M11 9.5l2 2.5h-3M7 12.5l1 2 1-2M8 5.6h.01' },
  coroa: { label: 'Coroa', path: 'M2 5l3 3 3-5 3 5 3-3-1.2 6.5H3.2L2 5ZM3.5 13.5h9' },
  oculos: { label: 'Óculos', path: 'M1.5 9a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0ZM9.5 9a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0ZM6.5 8.6c.9-.6 2.1-.6 3 0M1.6 8.4l1-3.6M14.4 8.4l-1-3.6' },
  // Groups
  casa: { label: 'Casa', path: 'M2 7.5 8 2.5l6 5V14H2V7.5ZM6.5 14v-4h3v4' },
  praia: { label: 'Praia', path: 'M2 7.5a6 5 0 0 1 12 0H2ZM8 7.5V14M3 14.5h10' },
  viagem: { label: 'Viagem', path: 'M14.5 1.5 1.5 7l5 2 2 5 6-12.5ZM6.5 9l8-7.5' },
  bar: { label: 'Bar', path: 'M3 5.5h7.5v8H3v-8ZM10.5 7h1.3A1.7 1.7 0 0 1 13.5 8.7v1.6A1.7 1.7 0 0 1 11.8 12h-1.3M5.5 8v3M8 8v3M3 5.5a1.8 1.8 0 0 1 2.5-2.2 2 2 0 0 1 3.5 0 1.6 1.6 0 0 1 1.5 2.2' },
  pizza: { label: 'Pizza', path: 'M2 4c4-2 8-2 12 0L8 14.5 2 4ZM2.9 5.6c3.4-1.4 6.8-1.4 10.2 0M6.5 7.6h.01M9.5 8.8h.01M8 11h.01' },
  mercado: { label: 'Mercado', path: 'M1.5 2.5h2l1.6 8h7.4l1.5-6H4.2M6.5 13.5h.01M11.5 13.5h.01' },
  festa: { label: 'Festa', path: 'M8 1.5a4 4.5 0 0 1 4 4.5c0 3-2.5 5-4 5S4 9 4 6a4 4.5 0 0 1 4-4.5ZM7.2 11 8 12.2l.8-1.2M8 12.2c0 1-1 1.3-1 2.3' },
  bola: { label: 'Futebol', path: 'M8 1.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 8 1.8ZM8 5.3l2.3 1.7-.9 2.7H6.6L5.7 7 8 5.3ZM8 5.3V1.9M10.3 7l3.3-1M9.4 9.7l1.9 2.9M6.6 9.7l-1.9 2.9M5.7 7 2.4 6' },
  acampar: { label: 'Acampamento', path: 'M1.5 13.5 8 2.5l6.5 11h-13ZM6 13.5l2-4 2 4' },
  carro: { label: 'Carro', path: 'M2 9.5l1.4-3.9a1.5 1.5 0 0 1 1.4-1.1h6.4a1.5 1.5 0 0 1 1.4 1.1L14 9.5v3H2v-3ZM2 9.5h12M4.5 12.5V14M11.5 12.5V14M4.6 11h.01M11.4 11h.01' },
  trabalho: { label: 'Trabalho', path: 'M1.5 5h13v8.5h-13V5ZM5.5 5V3.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V5M1.5 8.5h13' },
  estudo: { label: 'Estudo', path: 'M8 4C6.5 2.8 4 2.5 1.5 3v10c2.5-.5 5-.2 6.5 1 1.5-1.2 4-1.5 6.5-1V3C12 2.5 9.5 2.8 8 4ZM8 4v10' },
  coracao: { label: 'Coração', path: 'M8 13.5S2 10 2 6a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 4-6 7.5-6 7.5Z' },
  familia: { label: 'Família', path: 'M5.5 7.5a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6ZM1.5 13.5c.4-2.6 2-4 4-4s3.6 1.4 4 4M11 7.5a2 2 0 1 0 0-4M12 9.6c1.4.4 2.3 1.7 2.5 3.9' },
  aniversario: { label: 'Aniversário', path: 'M2.5 8.5h11v5h-11v-5ZM2.5 11c1.4 0 1.4-1 2.8-1s1.4 1 2.7 1 1.4-1 2.8-1 1.3 1 2.7 1M5 8.5v-2M8 8.5v-2M11 8.5v-2M5 4.5h.01M8 4.5h.01M11 4.5h.01' },
  musica: { label: 'Música', path: 'M6 12V3.5l7-1.5v8.5M6 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM13 10.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z' },
  academia: { label: 'Academia', path: 'M1.5 6.5v3M3.5 4.5v7M12.5 4.5v7M14.5 6.5v3M3.5 8h9' },
  pet: { label: 'Pet', path: 'M8 8.5c-2.2 0-3.8 2-3.8 3.5 0 1.3 1.4 1.6 3.8 1.6s3.8-.3 3.8-1.6c0-1.5-1.6-3.5-3.8-3.5ZM2 7.5a1.2 1.5 0 1 0 2.4 0 1.2 1.5 0 0 0-2.4 0ZM4.8 4.3a1.2 1.5 0 1 0 2.4 0 1.2 1.5 0 0 0-2.4 0ZM8.8 4.3a1.2 1.5 0 1 0 2.4 0 1.2 1.5 0 0 0-2.4 0ZM11.6 7.5a1.2 1.5 0 1 0 2.4 0 1.2 1.5 0 0 0-2.4 0Z' },
  mundo: { label: 'Mundo', path: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM1.5 8h13M8 1.5C6 3.5 5.2 5.5 5.2 8S6 12.5 8 14.5M8 1.5c2 2 2.8 4 2.8 6.5S10 12.5 8 14.5' },
  ideia: { label: 'Ideia', path: 'M5.8 11.5h4.4M6.3 14h3.4M8 1.5a4.5 4.5 0 0 0-2.5 8.3v1.7h5V9.8A4.5 4.5 0 0 0 8 1.5Z' },
} as const;

export type AvatarIcon = keyof typeof AVATAR_ICONS;

export const PERSON_ICONS: AvatarIcon[] = ['sol', 'lua', 'estrela', 'raio', 'folha', 'flor', 'gato', 'urso', 'peixe', 'cacto', 'ondas', 'montanha', 'bola', 'musica', 'jogo', 'cafe', 'foguete', 'coroa', 'oculos', 'coracao'];
export const GROUP_ICONS: AvatarIcon[] = ['casa', 'praia', 'viagem', 'bar', 'pizza', 'mercado', 'festa', 'bola', 'acampar', 'carro', 'trabalho', 'estudo', 'coracao', 'familia', 'aniversario', 'musica', 'academia', 'pet', 'mundo', 'ideia'];

export function isAvatarIcon(value: unknown): value is AvatarIcon {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(AVATAR_ICONS, value);
}
