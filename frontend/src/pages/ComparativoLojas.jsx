import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  adicionarLojaAoProduto,
  compararLojas,
  criarLoja,
  listarLojas,
  ProdutoError,
} from '../services/produtoService';
import { normalizar, urlPertenceALoja, validarUrlProduto } from '../utils/produto';
import './Dashboard.css';
import './Produtos.css';
import './ComparativoLojas.css';

// Mesmo limite do backend (MAX_OUTRAS_LOJAS + 1 = 6 lojas por produto).
const MAX_LOJAS = 6;

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const moeda = (valor) => {
  if (valor === null || valor === undefined) return '—';
  const n = Number(valor);
  return Number.isNaN(n) ? '—' : brl.format(n);
};
const frete = (valor) => {
  if (valor === null || valor === undefined) return '—';
  return Number(valor) === 0 ? 'Grátis' : moeda(valor);
};
const dataHora = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};

function ComparativoLojas() {
  const { produtoId } = useParams();
  const { token, sair } = useAuth();

  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);

  const [url, setUrl] = useState('');
  const [nomeLoja, setNomeLoja] = useState('');
  const [erros, setErros] = useState({});
  const [erroGeral, setErroGeral] = useState('');
  const [sucesso, setSucesso] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    let ativo = true;
    compararLojas(token, produtoId)
      .then((resposta) => {
        if (!ativo) return;
        setDados(resposta);
        setErro('');
      })
      .catch((err) => {
        if (!ativo) return;
        if (err.status === 401) {
          sair();
          return;
        }
        setErro(err.message || 'Não foi possível carregar o comparativo.');
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });
    return () => {
      ativo = false;
    };
  }, [token, produtoId, sair, tentativa]);

  // Descobre a loja pela URL; cria (POST /lojas) só se ela ainda não existir.
  async function obterLoja(host) {
    const lojas = await listarLojas(token);
    const existente = lojas.find((l) => urlPertenceALoja(host, l.dominio));
    if (existente) return existente;

    if (nomeLoja.trim().length < 2) {
      throw new ProdutoError('', { campos: { loja: 'Loja nova: informe o nome da loja.' } });
    }
    const mesmoNome = lojas.find((l) => normalizar(l.nome) === normalizar(nomeLoja));
    if (mesmoNome) {
      throw new ProdutoError('', {
        campos: { loja: `A URL não pertence à loja "${mesmoNome.nome}" (${mesmoNome.dominio}).` },
      });
    }
    try {
      return await criarLoja(token, { nome: nomeLoja.trim(), dominio: host });
    } catch (err) {
      if (err.status !== 409) throw err;
      const atual = (await listarLojas(token)).find((l) => urlPertenceALoja(host, l.dominio));
      if (atual) return atual;
      throw err;
    }
  }

  async function aoEnviar(ev) {
    ev.preventDefault();
    if (enviando) return;
    setErroGeral('');
    setSucesso('');

    const validacao = validarUrlProduto(url);
    if (validacao.erro) {
      setErros({ url: validacao.erro });
      document.getElementById('campo-url')?.focus();
      return;
    }
    setErros({});

    setEnviando(true);
    try {
      const loja = await obterLoja(validacao.host);
      await adicionarLojaAoProduto(token, produtoId, { urlProduto: url.trim(), lojaId: loja.id });
      setUrl('');
      setNomeLoja('');
      setSucesso(`Produto adicionado à loja ${loja.nome}. O preço aparece após a próxima coleta.`);
      setTentativa((v) => v + 1); // recarrega o comparativo
    } catch (err) {
      if (err.status === 401) {
        sair();
        return;
      }
      const campos = err.campos || {};
      if (Object.keys(campos).length) {
        setErros(campos);
        document.getElementById(`campo-${Object.keys(campos)[0]}`)?.focus();
      } else {
        setErroGeral(err.message || 'Erro ao adicionar a loja.');
      }
    } finally {
      setEnviando(false);
    }
  }

  const ofertas = dados?.ofertas ?? [];
  const melhor = ofertas.find((o) => o.produto_id === dados?.melhor_oferta_produto_id);
  const podeAdicionar = ofertas.length < MAX_LOJAS;

  return (
    <div className="dash pagina-comparativo">
      <div className="pagina-cabecalho">
        <div className="dash-titulo">
          <h1>Comparar lojas</h1>
          <p className="sub">{dados?.nome || 'Preço do mesmo produto em cada loja monitorada.'}</p>
        </div>
        <Link className="btn-link" to="/produtos">← Voltar para produtos</Link>
      </div>

      <section className="painel" aria-labelledby="titulo-comparativo">
        <div className="painel-topo">
          <div className="painel-titulo">
            <div>
              <h2 id="titulo-comparativo">Preço por loja</h2>
              <p className="sub">Preço da última coleta válida, já com frete quando informado.</p>
            </div>
          </div>
        </div>

        {carregando ? (
          <p className="vazio" role="status">Carregando comparativo…</p>
        ) : erro ? (
          <div className="erro" role="alert">
            <p>{erro}</p>
            <button type="button" className="btn-link" onClick={() => { setCarregando(true); setTentativa((v) => v + 1); }}>
              Tentar novamente
            </button>
          </div>
        ) : (
          <>
            {melhor ? (
              <p className="comparativo-resumo" role="status">
                Melhor oferta: <strong>{melhor.loja.nome}</strong> por <strong>{moeda(melhor.preco_atual)}</strong>
                {dados.economia !== null && Number(dados.economia) > 0 && (
                  <> — {moeda(dados.economia)} mais barato que a loja mais cara.</>
                )}
              </p>
            ) : (
              <p className="aviso" role="status">Nenhuma loja tem preço coletado ainda.</p>
            )}
            {ofertas.length === 1 && (
              <p className="sub">Você monitora este produto em uma loja só. Adicione outra abaixo para comparar.</p>
            )}

            <div className="tabela-rolagem">
              <table className="produtos-tabela">
                <thead>
                  <tr>
                    <th scope="col">Loja</th>
                    <th scope="col">Preço atual</th>
                    <th scope="col">Frete</th>
                    <th scope="col">Menor preço</th>
                    <th scope="col">Última coleta</th>
                    <th scope="col">Página</th>
                  </tr>
                </thead>
                <tbody>
                  {ofertas.map((oferta) => (
                    <tr key={oferta.produto_id} className={oferta.melhor_oferta ? 'oferta-melhor' : undefined}>
                      <td>
                        <strong>{oferta.loja.nome}</strong>
                        {oferta.melhor_oferta && (
                          <> <span className="selo selo-ponto selo-atingido">Melhor oferta</span></>
                        )}
                      </td>
                      <td>{oferta.preco_atual === null ? 'Sem coleta ainda' : moeda(oferta.preco_atual)}</td>
                      <td>{frete(oferta.frete)}</td>
                      <td>{moeda(oferta.menor_preco)}</td>
                      <td>{dataHora(oferta.data_hora_coleta)}</td>
                      <td>
                        <a className="relatorio-link" href={oferta.url_produto} target="_blank" rel="noreferrer">
                          Ver na loja
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <form className="comparativo-form" onSubmit={aoEnviar} noValidate>
              <h3>Adicionar outra loja</h3>
              {podeAdicionar ? (
                <>
                  <label className="comparativo-campo" htmlFor="campo-url">
                    URL do produto na outra loja
                    <input
                      id="campo-url"
                      type="url"
                      placeholder="https://www.loja.com.br/produto/123"
                      value={url}
                      onChange={(ev) => { setUrl(ev.target.value); setSucesso(''); setErros({}); }}
                      aria-invalid={Boolean(erros.url)}
                    />
                    {erros.url && <span className="comparativo-erro" role="alert">{erros.url}</span>}
                  </label>
                  <label className="comparativo-campo" htmlFor="campo-loja">
                    Nome da loja <span className="sub">(só se for uma loja nova)</span>
                    <input
                      id="campo-loja"
                      type="text"
                      placeholder="Ex.: Magazine Luiza"
                      value={nomeLoja}
                      onChange={(ev) => { setNomeLoja(ev.target.value); setErros({}); }}
                      aria-invalid={Boolean(erros.loja)}
                    />
                    {erros.loja && <span className="comparativo-erro" role="alert">{erros.loja}</span>}
                  </label>
                  {erroGeral && <p className="erro" role="alert">{erroGeral}</p>}
                  {sucesso && <p className="aviso aviso-ok" role="status">{sucesso}</p>}
                  <button type="submit" className="btn-primario" disabled={enviando}>
                    {enviando ? 'Adicionando…' : 'Adicionar loja'}
                  </button>
                </>
              ) : (
                <p className="sub">Limite de {MAX_LOJAS} lojas por produto atingido.</p>
              )}
            </form>
          </>
        )}
      </section>
    </div>
  );
}

export default ComparativoLojas;
