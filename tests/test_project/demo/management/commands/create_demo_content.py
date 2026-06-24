from django.conf import settings
from django.core.management.base import BaseCommand

from wagtail.models import Locale, Page, Site

from tests.test_project.demo.models import ContentPage


DEMO_CONTENT = {
    "nl": {
        "title": "Startpagina",
        "slug": "home-nl",
        "intro": "<p>Een compacte demo voor parallel meertalig redigeren.</p>",
        "heading": "Redigeren in meerdere talen",
        "paragraph": "<p>Vergelijk inhoud, toon en structuur terwijl je werkt.</p>",
        "quote": "Alle talen zijn gelijkwaardige versies van dezelfde pagina.",
        "quote_attribution": "Wagtail Side-by-Side",
        "cta_title": "Open de redactieworkflow",
        "cta_text": "Gebruik deze pagina om Side-by-Side vensters te testen.",
        "cta_button": "Start redigeren",
    },
    "en": {
        "title": "Homepage",
        "slug": "home-en",
        "intro": "<p>A compact demo for parallel multilingual editing.</p>",
        "heading": "Edit in multiple languages",
        "paragraph": "<p>Compare content, tone, and structure while you work.</p>",
        "quote": "All languages are equal versions of the same page.",
        "quote_attribution": "Wagtail Side-by-Side",
        "cta_title": "Open the editorial workflow",
        "cta_text": "Use this page to test Side-by-Side windows.",
        "cta_button": "Start editing",
    },
    "de": {
        "title": "Startseite",
        "slug": "home-de",
        "intro": "<p>Eine kompakte Demo fuer paralleles mehrsprachiges Redigieren.</p>",
        "heading": "In mehreren Sprachen bearbeiten",
        "paragraph": "<p>Vergleiche Inhalt, Ton und Struktur waehrend der Arbeit.</p>",
        "quote": "Alle Sprachen sind gleichwertige Versionen derselben Seite.",
        "quote_attribution": "Wagtail Side-by-Side",
        "cta_title": "Redaktionsworkflow oeffnen",
        "cta_text": "Nutze diese Seite, um Side-by-Side-Fenster zu testen.",
        "cta_button": "Bearbeitung starten",
    },
    "fr": {
        "title": "Page d'accueil",
        "slug": "home-fr",
        "intro": "<p>Une demo compacte pour l'edition multilingue en parallele.</p>",
        "heading": "Modifier dans plusieurs langues",
        "paragraph": "<p>Comparez le contenu, le ton et la structure pendant le travail.</p>",
        "quote": "Toutes les langues sont des versions equivalentes de la meme page.",
        "quote_attribution": "Wagtail Side-by-Side",
        "cta_title": "Ouvrir le flux editorial",
        "cta_text": "Utilisez cette page pour tester les fenetres Side-by-Side.",
        "cta_button": "Commencer l'edition",
    },
}


class Command(BaseCommand):
    help = "Create demo locales and translated ContentPage homepages."

    def handle(self, *args, **options):
        locales = self.create_locales()
        site_language_code = settings.LANGUAGE_CODE
        site_locale = locales[site_language_code]
        root = Page.get_first_root_node()

        source_page = self.get_or_create_translation_set_source(root, locales)
        site_page = self.get_or_create_translation(root, source_page, site_locale)

        for language_code, locale in locales.items():
            page = self.get_or_create_translation(root, source_page, locale)
            self.update_page_content(page, DEMO_CONTENT[language_code])
            self.publish(page)
            self.stdout.write(f"Created/updated {page.title} ({language_code})")
            if language_code == site_language_code:
                site_page = page

        site = self.set_default_site(site_page)
        self.delete_default_home_page(site.root_page)
        self.stdout.write(self.style.SUCCESS("Demo content is ready."))

    def create_locales(self):
        locales = {}
        for language_code, _language_name in settings.WAGTAIL_CONTENT_LANGUAGES:
            locale, _created = Locale.objects.get_or_create(language_code=language_code)
            locales[language_code] = locale
        return locales

    def get_or_create_translation_set_source(self, root, locales):
        slugs = [content["slug"] for content in DEMO_CONTENT.values()]
        existing_page = ContentPage.objects.filter(slug__in=slugs).first()
        if existing_page:
            return existing_page

        language_code = settings.LANGUAGE_CODE
        return self.create_page(root, locales[language_code], DEMO_CONTENT[language_code])

    def get_or_create_translation(self, root, source_page, locale):
        page = ContentPage.objects.filter(
            translation_key=source_page.translation_key,
            locale=locale,
        ).first()

        if page:
            return page

        language_code = locale.language_code
        return self.create_page(
            root,
            locale,
            DEMO_CONTENT[language_code],
            translation_key=source_page.translation_key,
        )

    def create_page(self, root, locale, content, translation_key=None):
        page = ContentPage(
            title=content["title"],
            slug=content["slug"],
            locale=locale,
        )
        if translation_key is not None:
            page.translation_key = translation_key
        root.add_child(instance=page)
        return page

    def update_page_content(self, page, content):
        page.title = content["title"]
        page.slug = content["slug"]
        page.intro = content["intro"]
        page.body = [
            ("heading", content["heading"]),
            ("paragraph", content["paragraph"]),
            (
                "quote",
                {
                    "text": content["quote"],
                    "attribution": content["quote_attribution"],
                },
            ),
            (
                "call_to_action",
                {
                    "title": content["cta_title"],
                    "text": content["cta_text"],
                    "button_text": content["cta_button"],
                    "button_url": "/admin/",
                },
            ),
            (
                "two_columns",
                {
                    "left": content["paragraph"],
                    "right": content["intro"],
                },
            ),
        ]
        page.save()

    def publish(self, page):
        page.save_revision().publish()

    def set_default_site(self, root_page):
        site = Site.objects.filter(is_default_site=True).first()
        if site:
            site.root_page = root_page
            site.save(update_fields=["root_page"])
            return site

        return Site.objects.create(
            hostname="localhost",
            port=80,
            root_page=root_page,
            is_default_site=True,
        )

    def delete_default_home_page(self, site_root_page):
        default_home_pages = Page.objects.filter(slug="home").exclude(
            id=site_root_page.id
        )

        for page in default_home_pages:
            title = page.title
            page.delete()
            self.stdout.write(f"Deleted default Wagtail page {title!r}.")
