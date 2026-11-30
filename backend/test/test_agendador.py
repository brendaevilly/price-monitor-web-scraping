from apscheduler.schedulers.background import BackgroundScheduler

from app.scheduler import JOB_ID, iniciar_agendador


def test_job_nao_e_descartado_quando_o_disparo_atrasa():
    """Sem misfire_grace_time o APScheduler pula a coleta atrasada em mais de 1 s."""
    scheduler = BackgroundScheduler()
    try:
        iniciar_agendador(scheduler, habilitado=True, intervalo_minutos=5, job_func=lambda: None)
        job = scheduler.get_job(JOB_ID)
        assert job.misfire_grace_time is None
        assert job.coalesce is True
        assert job.max_instances == 1
    finally:
        scheduler.shutdown(wait=False)


def test_job_nao_fica_pausado_quando_nao_roda_no_startup():
    """next_run_time=None pausa o job: ele precisa ter uma próxima execução agendada."""
    scheduler = BackgroundScheduler()
    try:
        iniciar_agendador(
            scheduler, habilitado=True, intervalo_minutos=60,
            executar_no_startup=False, job_func=lambda: None,
        )
        assert scheduler.get_job(JOB_ID).next_run_time is not None
    finally:
        scheduler.shutdown(wait=False)


def test_job_roda_ja_no_startup_quando_configurado():
    import threading

    executou = threading.Event()
    scheduler = BackgroundScheduler()
    try:
        iniciar_agendador(
            scheduler, habilitado=True, intervalo_minutos=60,
            executar_no_startup=True, job_func=executou.set,
        )
        assert executou.wait(timeout=5), "a coleta não rodou no startup"
    finally:
        scheduler.shutdown(wait=False)