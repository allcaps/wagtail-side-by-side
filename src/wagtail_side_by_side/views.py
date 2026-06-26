from urllib.parse import urlencode
from uuid import uuid4

from django.shortcuts import get_object_or_404, render
from django.urls import reverse

from wagtail.admin.auth import permission_denied
from wagtail.models import Page


def choose_language(request, page_id):
    page = get_object_or_404(Page.objects.select_related("locale"), id=page_id)
    if not page.permissions_for_user(request.user).can_edit():
        return permission_denied(request)

    session_id = request.GET.get("session") or str(uuid4())
    slot = request.GET.get("slot")
    open_page_ids = get_open_page_ids(request)
    pages = []
    for translation in get_editable_translations(page, request.user):
        if translation.id in open_page_ids:
            continue

        pages.append(
            {
                "page": translation,
                "locale": translation.locale,
                "edit_url": get_side_by_side_edit_url(
                    translation,
                    session_id,
                    page.id,
                    open_page_ids | {translation.id},
                    slot,
                ),
                "is_current": translation.id == page.id,
            }
        )

    return render(
        request,
        "wagtail_side_by_side/choose.html",
        {
            "page": page,
            "session_id": session_id,
            "pages": pages,
        },
    )


def get_open_page_ids(request):
    page_ids = set()
    for page_id in request.GET.getlist("open_pages"):
        try:
            page_ids.add(int(page_id))
        except ValueError:
            continue
    return page_ids


def get_editable_translations(page, user):
    translations = (
        Page.objects.filter(translation_key=page.translation_key)
        .select_related("locale")
        .order_by("locale__language_code")
    )
    return [
        translation
        for translation in translations
        if translation.permissions_for_user(user).can_edit()
    ]


def get_side_by_side_edit_url(page, session_id, origin_page_id, open_page_ids, slot):
    query = {
        "side_by_side": "1",
        "session": session_id,
        "origin_page": origin_page_id,
        "open_pages": sorted(open_page_ids),
    }
    if slot is not None:
        query["slot"] = slot

    query_string = urlencode(query, doseq=True)
    return f"{reverse('wagtailadmin_pages:edit', args=[page.id])}?{query_string}"
