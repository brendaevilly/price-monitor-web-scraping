import { describe, expect, it } from 'vitest';
import { descreverFrete, MAX_LOJAS_POR_PRODUTO, resumirComparativo } from './comparativo';

const formatar = (v) => `R$ ${v.toFixed(2).replace('.', ',')}`;
const oferta = (extra) => ({ produto_id: 'x', preco_atual: '100.00', melhor_oferta: false, ...extra });

describe('descreverFrete', () => {
  it('trata zero como grátis e ausência como não informado', () => {
    expect(descreverFrete('0.00', formatar)).toBe('Grátis');
    expect(descreverFrete(null, formatar)).toBe('Não informado');
    expect(descreverFrete(undefined, formatar)).toBe('Não informado');
  });
  it('formata o valor quando há frete', () => {
    expect(descreverFrete('19.90', formatar)).toBe('R$ 19,90');
  });
});

describe('resumirComparativo', () => {
  it('uma loja só: não há o que comparar', () => {
    const r = resumirComparativo({ ofertas: [oferta({ melhor_oferta: true })], economia: null });
    expect(r.poucaLoja).toBe(true);
    expect(r.economia).toBeNull();
  });
  it('duas lojas com preço: devolve a melhor oferta e a economia', () => {
    const r = resumirComparativo({
      ofertas: [oferta({ preco_atual: '90.00', melhor_oferta: true }), oferta({ preco_atual: '120.00' })],
      economia: '30.00',
    });
    expect(r.poucaLoja).toBe(false);
    expect(r.melhor.preco_atual).toBe('90.00');
    expect(r.economia).toBe(30);
    expect(r.semPreco).toBe(false);
  });
  it('nenhuma loja com coleta válida: semPreco e sem economia', () => {
    const r = resumirComparativo({
      ofertas: [oferta({ preco_atual: null }), oferta({ preco_atual: null })],
      economia: null,
    });
    expect(r.semPreco).toBe(true);
    expect(r.melhor).toBeNull();
    expect(r.economia).toBeNull();
  });
  it('economia zero (preços iguais) não é exibida', () => {
    const r = resumirComparativo({ ofertas: [oferta(), oferta()], economia: '0.00' });
    expect(r.economia).toBeNull();
  });
  it('limite de lojas por produto', () => {
    const ofertas = Array.from({ length: MAX_LOJAS_POR_PRODUTO }, () => oferta());
    expect(resumirComparativo({ ofertas }).limiteAtingido).toBe(true);
    expect(resumirComparativo({ ofertas: ofertas.slice(1) }).limiteAtingido).toBe(false);
  });
  it('resposta vazia não quebra', () => {
    expect(resumirComparativo(null).total).toBe(0);
  });
});