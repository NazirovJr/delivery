from celery import shared_task


@shared_task
def send_pushes_task(messages):
    from .push import send_pushes

    return sum(send_pushes([tuple(m) for m in messages]))
