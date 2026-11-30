"""Agendamento do ciclo coleta -> análise -> alerta com APScheduler (RF06)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.config import settings

logger = logging.getLogger(__name__)

JOB_ID = "coleta_periodica"

agendador = BackgroundScheduler(timezone="America/Sao_Paulo")


def executar_coleta_periodica() -> None:
    """Job do APScheduler: coleta -> histórico -> análise -> alerta (RF06, issue #66).

    Depois de cada coleta válida roda a análise e a avaliação de alertas do
    produto; coleta inválida não dispara nenhum dos dois (RN09).
    """
    from app.database import SessionLocal
    from app.services.ciclo_service import CicloMonitoramentoService

    logger.info("Iniciando coleta periódica de produtos ativos.")
    db = SessionLocal()
    try:
        ciclo = CicloMonitoramentoService().executar_ciclo(db)
        logger.info(
            "Coleta periódica concluída: %s produto(s), %s válida(s), "
            "%s analisado(s), %s alerta(s) enviado(s).",
            len(ciclo.produtos),
            ciclo.validas,
            ciclo.analisados,
            ciclo.alertas_enviados,
        )
    except Exception:
        logger.exception("Falha na coleta periódica.")
    finally:
        db.close()


def _montar_trigger(
    intervalo_minutos: int | None = None,
    intervalo_segundos: int | None = None,
) -> IntervalTrigger:
    segundos = (
        intervalo_segundos
        if intervalo_segundos is not None
        else settings.COLETA_SCHEDULER_INTERVALO_SEGUNDOS
    )
    if segundos is not None:
        return IntervalTrigger(seconds=max(1, segundos))
    minutos = (
        intervalo_minutos
        if intervalo_minutos is not None
        else settings.COLETA_SCHEDULER_INTERVALO_MINUTOS
    )
    return IntervalTrigger(minutes=max(1, minutos))


def iniciar_agendador(
    scheduler: BackgroundScheduler | None = None,
    *,
    intervalo_minutos: int | None = None,
    intervalo_segundos: int | None = None,
    executar_no_startup: bool | None = None,
    habilitado: bool | None = None,
    job_func=None,
) -> BackgroundScheduler:
    """Registra o job de intervalo e inicia o scheduler."""
    scheduler = scheduler or agendador
    if habilitado is None:
        habilitado = settings.COLETA_SCHEDULER_HABILITADO
    if not habilitado:
        logger.info("Agendador de coleta desabilitado por configuração.")
        return scheduler

    if executar_no_startup is None:
        executar_no_startup = settings.COLETA_SCHEDULER_EXECUTAR_NO_STARTUP

    trigger = _montar_trigger(intervalo_minutos, intervalo_segundos)
    # next_run_time=None PAUSA o job no APScheduler (nunca executa). Só informamos o
    # parâmetro quando queremos rodar já no startup; senão o gatilho calcula a próxima.
    extras = {"next_run_time": datetime.now(timezone.utc)} if executar_no_startup else {}
    scheduler.add_job(
        job_func or executar_coleta_periodica,
        trigger=trigger,
        id=JOB_ID,
        replace_existing=True,
        max_instances=1,
        coalesce=True,
        # Sem isto o padrão é 1 s: se o container atrasar o disparo (Docker no Windows,
        # PC em repouso, CPU ocupada) o APScheduler descarta a execução e nenhuma coleta
        # acontece ("Run time of job ... was missed"). None = executa sempre, mesmo atrasada.
        misfire_grace_time=None,
        **extras,
    )
    if not scheduler.running:
        scheduler.start()
    logger.info(
        "Agendador de coleta iniciado (%s). Próxima execução: %s.",
        trigger,
        getattr(scheduler.get_job(JOB_ID), "next_run_time", None),
    )
    return scheduler


def parar_agendador(scheduler: BackgroundScheduler | None = None) -> None:
    scheduler = scheduler or agendador
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("Agendador de coleta encerrado.")


def status_agendador(scheduler: BackgroundScheduler | None = None) -> dict:
    scheduler = scheduler or agendador
    job = scheduler.get_job(JOB_ID)
    proxima = job.next_run_time.isoformat() if job and job.next_run_time else None
    return {
        "ativo": bool(scheduler.running and job is not None),
        "intervalo_minutos": settings.COLETA_SCHEDULER_INTERVALO_MINUTOS,
        "intervalo_segundos": settings.COLETA_SCHEDULER_INTERVALO_SEGUNDOS,
        "proxima_execucao": proxima,
    }