
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
from supabase import Client, ClientOptions, create_client

from app.config import settings

# --- Conexão direta ao Postgres (SQLAlchemy) - usada para nossas tabelas de domínio ---
if not settings.DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL não configurada. Defina a variável de ambiente no arquivo .env "
        "com a connection string do Postgres do Supabase."
    )

engine = create_engine(settings.DATABASE_URL, pool_pre_ping=True)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# --- Cliente do Supabase Auth - usado para cadastro/login (auth.users) ---
if not settings.SUPABASE_URL or not settings.SUPABASE_SECRET_KEY:
    raise RuntimeError(
        "SUPABASE_URL / SUPABASE_SECRET_KEY não configuradas. Defina-as no .env "
        "(Project Settings > API no painel do Supabase)."
    )

def _opcoes_sem_sessao() -> ClientOptions:
    return ClientOptions(auto_refresh_token=False, persist_session=False)


# Cliente de ADMINISTRAÇÃO (cadastro, confirmação de e-mail, busca de e-mail para alertas).
# Nunca faça login com ele: ao entrar, a biblioteca troca a chave secreta pelo token do
# usuário em todos os cabeçalhos, e as chamadas admin passam a falhar com 403 "User not allowed".
supabase: Client = create_client(
    settings.SUPABASE_URL, settings.SUPABASE_SECRET_KEY, options=_opcoes_sem_sessao()
)


def novo_cliente_login() -> Client:
    """Cliente descartável para `sign_in_with_password`.

    Um por login: a sessão do usuário fica só nele e não contamina o cliente admin
    nem a sessão de outro usuário que esteja entrando ao mesmo tempo.
    """
    return create_client(
        settings.SUPABASE_URL, settings.SUPABASE_SECRET_KEY, options=_opcoes_sem_sessao()
    )