/** Minúsculas y sin tildes, en SQL, para buscar «rios» y encontrar «Ríos». */
export const SIN_TILDES = (expr: string) =>
  `translate(lower(${expr}), 'áéíóúüñàèìòù', 'aeiouunaeiou')`;

/** Lo mismo en el texto que escribe el usuario. */
export function sinTildes(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Escapa los comodines de LIKE para que la búsqueda sea literal. */
export function escaparLike(texto: string): string {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}
