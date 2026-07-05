from urllib.parse import urlencode, urlparse

from django.shortcuts import redirect
from django.templatetags.static import static
from django.urls import include, path, reverse
from django.utils.html import format_html
from django.utils.translation import gettext_lazy as _

from wagtail import hooks
from wagtail.admin import widgets as wagtailadmin_widgets

from .views import choose_language, side_by_side


def page_can_open_side_by_side(page, user):
    return not page.is_root() and page.permissions_for_user(user).can_edit()


def get_local_admin_next_url(next_url):
    admin_path = reverse("wagtailadmin_home")
    parsed_next_url = urlparse(next_url or "")
    if (
        parsed_next_url.path.startswith(admin_path)
        and not parsed_next_url.scheme
        and not parsed_next_url.netloc
    ):
        return next_url
    return None


def get_side_by_side_url(page, next_url=None):
    url = reverse("wagtail_side_by_side:shell", args=[page.id])
    local_next_url = get_local_admin_next_url(next_url)
    if local_next_url:
        url += "?" + urlencode({"next": local_next_url})
    return url


def get_button_attrs():
    return {"data-side-by-side-shell": "true"}


def is_embedded_side_by_side_request(request):
    return request.POST.get("wagtail_side_by_side") == "1"


def get_side_by_side_next_url(request, page):
    next_url = request.POST.get("wagtail_side_by_side_next")
    parsed_next_url = urlparse(next_url or "")
    edit_path = reverse("wagtailadmin_pages:edit", args=[page.id])
    if (
        parsed_next_url.path == edit_path
        and parsed_next_url.query
        and not parsed_next_url.scheme
        and not parsed_next_url.netloc
    ):
        return next_url
    return None


@hooks.register("register_admin_urls")
def register_admin_urls():
    urls = [
        path("<int:page_id>/", side_by_side, name="shell"),
        path("choose/<int:page_id>/", choose_language, name="choose"),
    ]

    return [
        path(
            "side-by-side/",
            include(
                (urls, "wagtail_side_by_side"),
                namespace="wagtail_side_by_side",
            ),
        )
    ]


@hooks.register("insert_global_admin_js")
def global_admin_js():
    return format_html(
        '<script src="{}"></script><script src="{}"></script>',
        static("wagtail_side_by_side/js/launcher.js"),
        static("wagtail_side_by_side/js/session.js"),
    )


@hooks.register("after_edit_page")
def stay_in_side_by_side_after_edit(request, page):
    if is_embedded_side_by_side_request(request):
        next_url = get_side_by_side_next_url(request, page)
        if next_url:
            return redirect(next_url)


@hooks.register("register_page_header_buttons")
def page_header_buttons(page, user, view_name, next_url=None):
    if page_can_open_side_by_side(page, user):
        yield wagtailadmin_widgets.Button(
            _("Open Side-by-Side"),
            get_side_by_side_url(page, next_url),
            icon_name="globe",
            attrs=get_button_attrs(),
            priority=80,
        )


@hooks.register("register_page_listing_more_buttons")
def page_listing_more_buttons(page, user, next_url=None):
    if page_can_open_side_by_side(page, user):
        yield wagtailadmin_widgets.Button(
            _("Open Side-by-Side"),
            get_side_by_side_url(page, next_url),
            icon_name="globe",
            attrs=get_button_attrs(),
            priority=80,
        )
