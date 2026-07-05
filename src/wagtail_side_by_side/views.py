from urllib.parse import urlencode, urlparse
from uuid import uuid4

from django.shortcuts import get_object_or_404, render
from django.urls import reverse

from wagtail.admin.auth import permission_denied
from wagtail.models import Page


def side_by_side(request, page_id):
    page = get_object_or_404(Page.objects.select_related("locale"), id=page_id)
    if not page.permissions_for_user(request.user).can_edit():
        return permission_denied(request)

    editable_translations = get_editable_translations(page, request.user)
    open_pages = get_shell_open_pages(request, page, editable_translations)
    open_page_ids = {translation.id for translation in open_pages}
    edit_panes = [
        {
            "pane_id": f"pane-{index}",
            "page": translation,
            "edit_url": get_side_by_side_edit_url(
                translation,
                "",
                page.id,
                open_page_ids,
                index,
                embedded=True,
                pane=f"pane-{index}",
            ),
        }
        for index, translation in enumerate(open_pages)
    ]
    choose_url = get_choose_url(page, open_page_ids, embedded=True)
    has_page_param = "page" in request.GET

    return render(
        request,
        "wagtail_side_by_side/side_by_side.html",
        {
            "page": page,
            "edit_panes": edit_panes,
            "choose_url": choose_url,
            "editable_translation_ids": [
                translation.id for translation in editable_translations
            ],
            "next_url": get_next_url(request, page),
            "show_chooser": not has_page_param,
        },
    )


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
                    embedded=request.GET.get("embedded") == "1",
                ),
            }
        )

    return render(
        request,
        "wagtail_side_by_side/choose.html",
        {
            "page": page,
            "session_id": session_id,
            "pages": pages,
            "embedded": request.GET.get("embedded") == "1",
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


def get_shell_page_ids(request):
    page_ids = []
    for page_id in request.GET.getlist("page"):
        try:
            page_ids.append(int(page_id))
        except ValueError:
            continue
    return page_ids


def get_shell_open_pages(request, page, editable_translations):
    pages_by_id = {translation.id: translation for translation in editable_translations}
    open_page_ids = [page.id]
    for page_id in get_shell_page_ids(request):
        if page_id not in open_page_ids and page_id in pages_by_id:
            open_page_ids.append(page_id)

    return [
        pages_by_id[page_id]
        for page_id in open_page_ids
        if page_id in pages_by_id
    ]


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


def get_next_url(request, page):
    next_url = request.GET.get("next")
    admin_path = reverse("wagtailadmin_home")
    parsed_next_url = urlparse(next_url or "")
    if (
        parsed_next_url.path.startswith(admin_path)
        and not parsed_next_url.scheme
        and not parsed_next_url.netloc
    ):
        return next_url

    return reverse("wagtailadmin_pages:edit", args=[page.id])


def get_choose_url(page, open_page_ids, embedded=False):
    query = {
        "side_by_side": "1",
        "origin_page": page.id,
        "open_pages": sorted(open_page_ids),
    }
    if embedded:
        query["embedded"] = "1"

    query_string = urlencode(query, doseq=True)
    return f"{reverse('wagtail_side_by_side:choose', args=[page.id])}?{query_string}"


def get_side_by_side_edit_url(
    page,
    session_id,
    origin_page_id,
    open_page_ids,
    slot,
    embedded=False,
    pane=None,
):
    query = {
        "side_by_side": "1",
        "origin_page": origin_page_id,
        "open_pages": sorted(open_page_ids),
    }
    if session_id:
        query["session"] = session_id
    if slot is not None:
        query["slot"] = slot
    if embedded:
        query["embedded"] = "1"
    if pane:
        query["pane"] = pane

    query_string = urlencode(query, doseq=True)
    return f"{reverse('wagtailadmin_pages:edit', args=[page.id])}?{query_string}"
