# Wagtail Side-by-Side Implementation Plan

## Summary

Build wagtail-side-by-side as a Wagtail admin enhancement for desktop
multilingual page editing. V1 uses Wagtail’s existing i18n and Simple
Translation foundations, adds a Side-by-Side launcher in the normal
Wagtail UI, opens normal Wagtail edit forms in coordinated browser
windows, and provides a chooser window at choose/<page_id>/.

Out of scope for V1: machine translation, copy-to-translation
behavior, preview mode, mobile layout, custom save/publish behavior,
server-side session persistence, and guaranteed OS-level window
control.

Browser note: Side-by-Side requires the browser to allow multiple popup
windows for the Wagtail admin origin. The launcher should state this
requirement clearly and fail with a visible message when the browser blocks
one of the windows.

## Key Changes

- [x] First enable the test/demo project for Wagtail multilingual
  editing:
    - [x] Set USE_I18N = True and WAGTAIL_I18N_ENABLED = True.
    - [x] Configure LANGUAGES and WAGTAIL_CONTENT_LANGUAGES.
    - [x] Add wagtail.locales if locale management UI is wanted.
    - [x] Add wagtail.contrib.simple_translation.
    - [x] Run migrations and ensure translation permissions are
      available.

- [x] Replace the copied Simple Translation hooks in wagtail_hooks.py
  with Side-by-Side-specific hooks.
    - [x] Remove the copied Simple Translation hooks and missing view
      imports.
    - [x] Add the basic Side-by-Side buttons and chooser URL.
    - [x] Add the JavaScript launcher and asset hooks.

- [x] Add a Wagtail page header/listing action labeled Open
  Side-by-Side.
- [x] Register one package admin URL:
    - [x] side-by-side/choose/<int:page_id>/

- [x] Do not add a launcher view. The Wagtail button launches windows
  directly through JavaScript.

- [ ] Add package templates/static assets for:
    - [x] basic language chooser window,
    - [x] basic launch JavaScript,
    - [x] basic focused edit-mode CSS,
    - [x] basic session/shared-state JavaScript,
    - [x] basic scroll sync JavaScript,
    - [x] basic floating Side-by-Side bird menu,
    - [x] basic canvas visual flow overlay.

## Completed Demo/Test Project Extras

- [x] Added a demo Wagtail app to the test project:
    - [x] ContentPage page model.
    - [x] Rich text intro field.
    - [x] StreamField body with heading, paragraph, quote, call-to-action,
      image, and two-column blocks.
    - [x] Minimal frontend template so demo pages can render normally.

- [x] Added a create_demo_content management command:
    - [x] Creates locales from WAGTAIL_CONTENT_LANGUAGES.
    - [x] Creates one translated homepage set for nl, en, de, and fr.
    - [x] Applies translated titles, slugs, intro text, and StreamField
      content.
    - [x] Publishes all demo homepages.
    - [x] Uses the current LANGUAGE_CODE as the site homepage locale.
    - [x] Connects the default Wagtail Site object to the English homepage
      when LANGUAGE_CODE = "en".
    - [x] Deletes Wagtail's starter page with slug home after the new demo
      homepage is wired to the Site object.

## Implementation Details

- [x] Launcher behavior:
    - [x] The Wagtail action button is rendered in the regular admin UI.
    - [x] Its click handler creates a new session id and opens:
        - the current page’s normal Wagtail edit URL with ?
          side_by_side=1&session=<uuid>,

        - /admin/side-by-side/choose/<page_id>/?session=<uuid>.

    - [x] The original Wagtail tab remains untouched and is not part of
      the session.
    - [x] If popup windows are blocked, the launcher fails with a
      visible message instead of navigating the current tab.
    - [ ] Add a visible disclaimer/help text that users must allow
      popups for the Wagtail admin origin.

- [ ] Chooser behavior:
    - [x] choose/<page_id>/ treats page_id as any page in a Wagtail
      translation set.

    - [x] It finds peers through shared translation_key and locale.
    - [x] It lists only editable peer pages that are not already open in
      the session.

    - [ ] Selecting a language opens that peer page’s normal edit URL in
      Side-by-Side mode and closes/replaces the chooser window.

- [ ] Window/session behavior:
    - [x] Use BroadcastChannel keyed by session id as the primary shared-
      state channel.

    - [ ] Use localStorage/storage events only as a fallback or for
      browser-window prototype ideas.

    - [x] Maintain ordered participants with window id, page id,
      role, screen geometry, scroll state, and heartbeat timestamp.

    - [ ] Support add language, move left, move right, close this window,
      and close all windows.
        - [x] Add language.
        - [x] Close this window.
        - [ ] Move left.
        - [ ] Move right.
        - [ ] Close all windows.

    - [x] Reposition windows horizontally across available screen width
      when the browser allows it.

    - [x] Clean up missing windows through heartbeat timeout.

- [ ] Edit mode:
    - [ ] Activate only when side_by_side=1 is present.
    - [ ] Keep the real Wagtail edit form and all native save, publish,
      validation, moderation, and workflow controls.

    - [ ] Hide non-editing chrome such as main navigation, explorer
      navigation, breadcrumbs, and account controls.

- [ ] Scroll and visual sync:
    - [x] Match content elements by stable identifiers:
        - [ ] Wagtail/content-path data attributes when present,
        - [ ] StreamField block ids when present,
        - [x] form control name,
        - [ ] known field ids such as title, slug, seo_title.

    - [x] Broadcast the active marker from the focused window.
    - [x] Peer windows scroll matching markers into comparable viewport
      positions.

    - [x] Add a canvas overlay that visualizes the active marker locally.

    - [ ] If geometry or marker data is incomplete, degrade to local
      highlighting only.

## Test Plan

- [ ] Python/Django tests:
    - [x] i18n and Simple Translation apps/settings are enabled in the
      test project.

    - [ ] Admin Side-by-Side URL is registered.
    - [ ] Side-by-Side button appears for editable non-root pages.
    - [ ] Chooser resolves all pages with the same translation_key.
    - [ ] Chooser excludes already-open locale ids from the query string/
      session payload.

    - [ ] Chooser respects page edit permissions.

- [ ] JavaScript tests:
    - [ ] Launcher opens edit and chooser URLs from one user click.
    - [ ] Session state updates when windows join, move, close, or
      heartbeat out.

    - [ ] Bird menu emits the expected session commands.
    - [ ] Content-marker extraction works for normal fields and
      StreamField-like markup.

    - [ ] Scroll sync ignores self-originated events and throttles
      repeated updates.

- [ ] Manual acceptance:
    - [x] Create or prepare at least two translated pages through Wagtail
      i18n/Simple Translation.

    - [ ] Open Side-by-Side from one Wagtail edit/admin page.
    - [ ] Verify initial layout: current language edit window plus
      chooser.

    - [ ] Select a second language and confirm both edit windows remain
      normal Wagtail forms.

    - [ ] Add a third language, move windows left/right, close one window,
      and close all windows.

    - [ ] Save draft and publish from a Side-by-Side edit window using
      Wagtail’s native controls.

## Assumptions

- V1 depends on Wagtail’s built-in locale and translation_key model
  fields rather than creating its own translation-set model.

- Simple Translation is used to create/manage translated page copies,
  but Side-by-Side does not reuse its “Translate” UI or copy workflow.

- Browser window control is intentionally best-effort; exact placement
  is not guaranteed by browsers.

- The existing windows/ files are research prototypes for shared
  state, geometry, and visual lines; production code should be
  rewritten into package static assets.
