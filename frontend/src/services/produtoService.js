import api from './api';

// ---- UC04: cadastrar produto monitorado ----

// Erro padronizado para a tela: { message, status, campos: { nome|url|loja|preco: msg } }
export class ProdutoError extends Error {
  constructor(message, { status = 0, campos = {} } = {}) {
    super(message);
    this.name = 'ProdutoError';
    this.status = status;
    this.campos = campos;
  }
}

// Nome do campo no backend -> nome do campo no formulário
const CAMPO_POR_LOC = { nome: 'nome', url_produto: 'url', loja_id: 'loja', dominio: 'loja', preco_alvo: 'preco' };
const limparMsg = (msg) => String(msg || '').replace(/^Value error,\s*/i, '');

function traduzirErro(error) {
  if (!error.response) {
    return new ProdutoError('Não foi possível conectar ao servidor. Tente novamente.');
  }
  const { status, data } = error.response;
  const detail = data?.detail;

  if (status === 401) return new ProdutoError('Sua sessão expirou. Entre novamente.', { status });

  const CAMPO_POR_NOME = { nome: 'nome', 'URL do produto': 'url', loja: 'loja', 'domínio': 'loja', 'preço-alvo': 'preco' };

  if (Array.isArray(data?.erros)) {
    const campos = {};
    for (const e of data.erros) {
      const campo = CAMPO_POR_NOME[e.campo];
      if (campo && !campos[campo]) campos[campo] = e.mensagem;
    }
    const message = Object.keys(campos).length
      ? 'Corrija os campos destacados.'
      : (typeof detail === 'string' ? detail : 'Dados inválidos.');
    return new ProdutoError(message, { status, campos });
  }
  // 422 do Pydantic: lista de { loc: ['body', 'url_produto'], msg }
  if (Array.isArray(detail)) {
    const campos = {};
    for (const item of detail) {
      const campo = CAMPO_POR_LOC[item.loc?.[item.loc.length - 1]];
      if (campo && !campos[campo]) campos[campo] = limparMsg(item.msg);
    }
    const message = Object.keys(campos).length ? 'Corrija os campos destacados.' : 'Dados inválidos.';
    return new ProdutoError(message, { status, campos });
  }

  if (status >= 500) {
    return new ProdutoError('Serviço indisponível no momento. Tente novamente em instantes.', { status });
  }

  if (typeof detail === 'string') {
    // Ex.: loja inexistente / URL que não pertence à loja -> mostra no campo Loja
    if ([400, 404, 422].includes(status) && /loja/i.test(detail)) {
      return new ProdutoError(detail, { status, campos: { loja: detail } });
    }
    return new ProdutoError(detail, { status });
  }
  return new ProdutoError('Erro inesperado.', { status });
}

// Passa o token explicitamente: funciona com ou sem interceptor no `api`.
const auth = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

async function chamar(promessa) {
  try {
    const { data } = await promessa;
    return data;
  } catch (error) {
    throw traduzirErro(error);
  }
}

export const listarLojas = (token) => chamar(api.get('/lojas', auth(token)));

export const criarLoja = (token, { nome, dominio }) =>
  chamar(api.post('/lojas', { nome, dominio }, auth(token)));

// precoAlvo vai como string ("1299.90") para o Decimal do Pydantic não sofrer com float
export const criarProduto = (token, { nome, urlProduto, lojaId, precoAlvo }) =>
  chamar(
    api.post(
      '/produtos',
      {
        nome,
        url_produto: urlProduto,
        loja_id: lojaId,
        ...(precoAlvo != null ? { preco_alvo: precoAlvo.toFixed(2) } : {}),
      },
      auth(token)
    )
  );

// ---- Issue #104: o mesmo produto em várias lojas ----

// Comparativo do produto entre as lojas que o usuário monitora (mais barata primeiro).
export const compararLojas = (token, produtoId) =>
  chamar(api.get(`/produtos/${produtoId}/lojas`, auth(token)));

// Monitora o mesmo produto em mais uma loja. nome e precoAlvo são opcionais:
// o backend herda os do produto original.
export const adicionarLojaAoProduto = (token, produtoId, { urlProduto, lojaId, nome, precoAlvo }) =>
  chamar(
    api.post(
      `/produtos/${produtoId}/lojas`,
      {
        url_produto: urlProduto,
        loja_id: lojaId,
        ...(nome ? { nome } : {}),
        ...(precoAlvo != null ? { preco_alvo: precoAlvo.toFixed(2) } : {}),
      },
      auth(token)
    )
  );
