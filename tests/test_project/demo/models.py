from django.db import models

from wagtail.admin.panels import FieldPanel
from wagtail.fields import RichTextField, StreamField
from wagtail.images.blocks import ImageChooserBlock
from wagtail.models import Page
from wagtail import blocks


class ContentPage(Page):
    intro = RichTextField(blank=True)
    body = StreamField(
        [
            ("heading", blocks.CharBlock(form_classname="title")),
            ("paragraph", blocks.RichTextBlock()),
            (
                "quote",
                blocks.StructBlock(
                    [
                        ("text", blocks.TextBlock()),
                        ("attribution", blocks.CharBlock(required=False)),
                    ],
                    icon="openquote",
                ),
            ),
            (
                "call_to_action",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock()),
                        ("text", blocks.TextBlock(required=False)),
                        ("button_text", blocks.CharBlock(required=False)),
                        ("button_url", blocks.URLBlock(required=False)),
                    ],
                    icon="link",
                ),
            ),
            (
                "image",
                blocks.StructBlock(
                    [
                        ("image", ImageChooserBlock()),
                        ("caption", blocks.CharBlock(required=False)),
                    ],
                    icon="image",
                ),
            ),
            (
                "two_columns",
                blocks.StructBlock(
                    [
                        ("left", blocks.RichTextBlock()),
                        ("right", blocks.RichTextBlock()),
                    ],
                    icon="placeholder",
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    content_panels = Page.content_panels + [
        FieldPanel("intro"),
        FieldPanel("body"),
    ]

    parent_page_types = ["wagtailcore.Page"]
    subpage_types = []

    class Meta:
        verbose_name = "content page"
