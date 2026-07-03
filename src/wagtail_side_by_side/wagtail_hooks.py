from urllib.parse import urlencode

from django.templatetags.static import static
from django.urls import include, path, reverse
from django.utils.html import format_html
from django.utils.translation import gettext_lazy as _

from wagtail import hooks
from wagtail.admin import widgets as wagtailadmin_widgets

from .views import choose_language, side_by_side


def page_can_open_side_by_side(page, user):
    return not page.is_root() and page.permissions_for_user(user).can_edit()


def get_choose_url(page):
    query_string = urlencode(
        {
            "side_by_side": "1",
            "origin_page": page.id,
            "open_pages": page.id,
        }
    )
    return f"{reverse('wagtail_side_by_side:choose', args=[page.id])}?{query_string}"


def get_side_by_side_url(page):
    return reverse("wagtail_side_by_side:shell", args=[page.id])


def get_edit_url(page):
    query_string = urlencode(
        {
            "side_by_side": "1",
            "origin_page": page.id,
            "open_pages": page.id,
        }
    )
    return f"{reverse('wagtailadmin_pages:edit', args=[page.id])}?{query_string}"


def get_button_attrs(page):
    return {
        "data-side-by-side-shell": "true",
        "data-side-by-side-edit-url": get_edit_url(page),
        "data-side-by-side-choose-url": get_choose_url(page),
    }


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


@hooks.register("register_page_header_buttons")
def page_header_buttons(page, user, view_name, next_url=None):
    if page_can_open_side_by_side(page, user):
        yield wagtailadmin_widgets.Button(
            _("Open Side-by-Side"),
            get_side_by_side_url(page),
            icon_name="globe",
            attrs=get_button_attrs(page),
            priority=80,
        )


@hooks.register("register_page_listing_more_buttons")
def page_listing_more_buttons(page, user, next_url=None):
    if page_can_open_side_by_side(page, user):
        yield wagtailadmin_widgets.Button(
            _("Open Side-by-Side"),
            get_side_by_side_url(page),
            icon_name="globe",
            attrs=get_button_attrs(page),
            priority=80,
        )
