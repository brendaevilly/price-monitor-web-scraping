// Regras de apresentação do comparativo entre lojas (GET /produtos/{id}/lojas, issue #104).
// Funções puras, sem React, para ficarem fáceis de testar.

// Mesmo limite do backend: o produto original + até 5 outras lojas.
export const MAX_LOJAS_POR_PRODUTO = 6;

const num = (v) => (v === null || v === undefined ? null : Number(v));

/** Frete como texto: 0 = grátis; null = a página não informou. */
export function descreverFrete(frete, formatar) {
  const valor = num(frete);
  if (valor === null || Number.isNaN(valor)) return 'Não informado';
  if (valor === 0) return 'Grátis';
  return formatar(valor);
}

/**
 * Resume o comparativo para a tela.
 * - `semPreco`: nenhuma loja tem coleta válida ainda (RN09).
 * - `poucaLoja`: só uma loja monitorada; não há o que comparar.
 * - `melhor`: a oferta mais barata (já vem em primeiro lugar do backend).
 * - `economia`: diferença entre a mais cara e a mais barata (só com 2+ lojas com preço).
 */
export function resumirComparativo(comparativo) {
  const ofertas = comparativo?.ofertas ?? [];
  const comPreco = ofertas.filter((o) => num(o.preco_atual) !== null);
  const melhor = ofertas.find((o) => o.melhor_oferta) ?? null;
  const economia = num(comparativo?.economia);
  return {
    total: ofertas.length,
    poucaLoja: ofertas.length < 2,
    semPreco: ofertas.length > 0 && comPreco.length === 0,
    melhor,
    economia: economia !== null && economia > 0 ? economia : null,
    limiteAtingido: ofertas.length >= MAX_LOJAS_POR_PRODUTO,
  };
}