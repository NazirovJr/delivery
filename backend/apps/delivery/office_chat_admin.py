"""«Чаты с курьерами»: the office reads and answers courier messages in the web admin."""
from django.contrib import admin, messages
from django.contrib.admin.views.decorators import staff_member_required
from django.core.exceptions import PermissionDenied
from django.shortcuts import get_object_or_404, redirect, render
from django.utils.translation import gettext as _

from . import office_chat
from .models import Rider


def _check(request, perm):
    if not request.user.has_perm(perm):
        raise PermissionDenied


@staff_member_required
def chats(request, rider_id=None):
    _check(request, "delivery.view_officemessage")
    current = get_object_or_404(Rider.objects.select_related("user"), pk=rider_id) if rider_id else None
    if current and request.method == "POST":
        _check(request, "delivery.add_officemessage")
        try:
            office_chat.send(current, request.user, request.POST.get("message"), from_office=True)
        except office_chat.ChatError as e:
            messages.error(request, str(e))
        return redirect("office_chats", rider_id=current.pk)
    if current:
        office_chat.mark_read(current, by_office=True)
    return render(request, "admin/office_chats.html", {
        **admin.site.each_context(request),
        "title": _("Courier chats"),
        "threads": office_chat.threads(),
        "current": current,
        "thread": office_chat.thread(current) if current else [],
    })
