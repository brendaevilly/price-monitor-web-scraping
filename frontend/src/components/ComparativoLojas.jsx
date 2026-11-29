import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { adicionarLojaAoProduto, compararLojas } from '../services/dashboardService';
import { criarLoja, listarLojas } from '../services/produtoService';
import { descreverFrete, resumirComparativo } from '../utils/comparativo';
import { urlPertenceALoja, validarUrlProduto } from '../utils/produto';
import './ComparativoLojas.css';

/* Issue #104: o mesmo produto em várias lojas (GET /produtos/{id}/lojas) e o
   formulário para monitorá-lo em mais uma loja (POST /produtos/{id}/lojas).
   Reaproveita .selo, .aviso, .erro, .vazio, .btn-link, .btn-primario e .config-msg
   do Dashboard.css. */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

// O Pydantic serializa Decimal como string ("3200.00").
const num = (v) => (v === null || v === undefined ? null : Number(v));

function moeda(v) {
  const n = num(v);
  return n === null || Number.isNaN(n) ? '—' : brl.format(n);
}

const dataColeta = (iso) =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

function Tabela({ ofertas, produtoId }) {
  return (
    <div className="relatorio-rolagem">
      <table className="tabela-comparativo">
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
          {ofertas.map((oferta) => {
            const semPreco = num(oferta.preco_atual) === null;
            return (
              <tr key={oferta.produto_id} className={oferta.melhor_oferta ? 'comparativo-melhor' : undefined}>
                <td>
                  <strong>{oferta.loja.nome}</strong>
                  {oferta.produto_id === produtoId && (
                    <small className="comparativo-origem">produto selecionado</small>
                  )}
                  {oferta.melhor_oferta && <span className="selo selo-atingido">Melhor oferta</span>}
                </td>
                <td>
                  {semPreco ? (
                    <>
                      —<small className="comparativo-origem">Sem coleta válida</small>
                    </>
                  ) : (
                    <>
                      <strong>{moeda(oferta.preco_atual)}</strong>
                      <small className="comparativo-origem">já com frete</small>
                    </>
                  )}
                </td>
                <td>{semPreco ? '—' : descreverFrete(oferta.frete, moeda)}</td>
                <td>{moeda(oferta.menor_preco)}</td>
                <td>{dataColeta(oferta.data_hora_coleta)}</td>
                <td>
                  <a className="relatorio-link" href={oferta.url_produto} target="_blank" rel="noreferrer">
                    Ver na loja
                  </a>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Resultado({ comparativo, produtoId }) {
  const resumo = resumirComparativo(comparativo);

  let aviso = null;
  if (resumo.poucaLoja) {
    aviso = 'Você monitora este produto em apenas uma loja. Adicione outra loja para comparar os preços.';
  } else if (resumo.semPreco) {
    aviso = 'Ainda não há preços coletados nas lojas deste produto.';
  }

  return (
    <>
      {resumo.melhor && !resumo.poucaLoja && (
        <p className="comparativo-destaque">
          Melhor oferta: <strong>{resumo.melhor.loja.nome}</strong> por{' '}
          <strong>{moeda(resumo.melhor.preco_atual)}</strong>
          {resumo.economia !== null && (
            <>
              {' '}— uma economia de <strong className="comparativo-economia">{moeda(resumo.economia)}</strong> em
              relação à loja mais cara.
            </>
          )}
        </p>
      )}
      {aviso && (
        <p className="aviso" role="status">
          {aviso}
        </p>
      )}
      <Tabela ofertas={comparativo.ofertas} produtoId={produtoId} />
    </>
  );
}

function FormularioLoja({ produtoId, ofertas, onAdicionada }) {
  const { token } = useAuth();
  const [url, setUrl] = useState('');
  const [nomeLoja, setNomeLoja] = useState('');
  const [precisaNome, setPrecisaNome] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState(null); // { tipo: 'ok' | 'erro', texto }

  async function aoAdicionar(evento) {
    evento.preventDefault();
    if (enviando) return;
    setMensagem(null);

    const validacao = validarUrlProduto(url);
    if (validacao.erro) {
      setMensagem({ tipo: 'erro', texto: validacao.erro });
      return;
    }

    setEnviando(true);
    try {
      // Descobre a loja pelo domínio da URL; só cria uma nova se ela ainda não existir.
      const lojas = await listarLojas(token);
      let loja = lojas.find((l) => urlPertenceALoja(validacao.host, l.dominio));
      if (!loja) {
        if (nomeLoja.trim().length < 2) {
          setPrecisaNome(true);
          setMensagem({ tipo: 'erro', texto: 'Esta loja ainda não está cadastrada. Informe o nome dela para continuar.' });
          return;
        }
        loja = await criarLoja(token, { nome: nomeLoja.trim(), dominio: validacao.host });
      }

      if (ofertas.some((o) => o.loja.id === loja.id)) {
        setMensagem({ tipo: 'erro', texto: `Você já monitora este produto na loja "${loja.nome}".` });
        return;
      }

      const novo = await adicionarLojaAoProduto(produtoId, { lojaId: loja.id, urlProduto: url.trim() });
      setUrl('');
      setNomeLoja('');
      setPrecisaNome(false);
      setMensagem({ tipo: 'ok', texto: `Loja "${loja.nome}" adicionada ao monitoramento.` });
      onAdicionada(novo);
    } catch (e) {
      setMensagem({ tipo: 'erro', texto: e.message || 'Não foi possível adicionar a loja.' });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="comparativo-form" onSubmit={aoAdicionar} noValidate>
      <label className="comparativo-campo">
        <span>Adicionar outra loja</span>
        <input
          type="url"
          placeholder="Cole o link do mesmo produto em outra loja"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={enviando}
        />
      </label>
      {precisaNome && (
        <label className="comparativo-campo comparativo-campo-nome">
          <span>Nome da loja</span>
          <input
            type="text"
            placeholder="Ex.: Magazine Luiza"
            value={nomeLoja}
            onChange={(e) => setNomeLoja(e.target.value)}
            disabled={enviando}
          />
        </label>
      )}
      <button type="submit" className="btn-primario" disabled={enviando}>
        {enviando ? 'Adicionando…' : 'Adicionar loja'}
      </button>
      <p className="config-msg" data-tipo={mensagem?.tipo} role={mensagem?.tipo === 'erro' ? 'alert' : 'status'}>
        {mensagem?.texto}
      </p>
    </form>
  );
}

function ComparativoLojas({ produtoId, onLojaAdicionada }) {
  const [tentativa, setTentativa] = useState(0);
  // Guarda a chave da requisição junto do resultado: se a chave atual mudou
  // (outro produto, nova tentativa, loja adicionada), o resultado antigo é descartado
  // e a tela mostra "carregando" sem precisar de setState síncrono no efeito.
  const [resultado, setResultado] = useState(null); // { chave, comparativo } | { chave, erro }

  const chave = `${produtoId}|${tentativa}`;

  useEffect(() => {
    let ativo = true;
    compararLojas(produtoId).then(
      (comparativo) => ativo && setResultado({ chave, comparativo }),
      (e) => ativo && setResultado({ chave, erro: e.message || 'Não foi possível carregar a comparação entre lojas.' })
    );
    return () => {
      ativo = false;
    };
  }, [produtoId, chave]);

  const carregando = resultado?.chave !== chave;

  let corpo;
  if (carregando) {
    corpo = (
      <p className="vazio" role="status">
        Carregando comparação…
      </p>
    );
  } else if (resultado.erro) {
    corpo = (
      <div className="comparativo-erro">
        <p className="erro" role="alert">
          {resultado.erro}
        </p>
        <button type="button" className="btn-link" onClick={() => setTentativa((t) => t + 1)}>
          Tentar novamente
        </button>
      </div>
    );
  } else {
    corpo = <Resultado comparativo={resultado.comparativo} produtoId={produtoId} />;
  }

  const ofertas = !carregando && !resultado.erro ? resultado.comparativo.ofertas : null;
  const limiteAtingido = ofertas !== null && resumirComparativo(resultado.comparativo).limiteAtingido;

  return (
    <section className="comparativo" aria-labelledby="titulo-comparativo" aria-busy={carregando}>
      <h3 id="titulo-comparativo">Comparação entre lojas</h3>
      {corpo}
      {ofertas !== null &&
        (limiteAtingido ? (
          <p className="comparativo-nota">Limite de lojas por produto atingido.</p>
        ) : (
          <FormularioLoja
            produtoId={produtoId}
            ofertas={ofertas}
            onAdicionada={(novo) => {
              onLojaAdicionada?.(novo);
              setTentativa((t) => t + 1);
            }}
          />
        ))}
    </section>
  );
}

export default ComparativoLojas;