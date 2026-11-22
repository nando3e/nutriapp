/** Minúsculas, sin acentos ni signos raros, espacios simples. */
export function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9.,/\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
