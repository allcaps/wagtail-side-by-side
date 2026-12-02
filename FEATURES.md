# Side-by-Side feature inventory

This document lists the features and behaviours currently implemented for the Wagtail side-by-side editing flow.

## Wagtail integration

- Adds an `Open Side-by-Side` button to Wagtail page edit headers.
- Adds an `Open Side-by-Side` action to page listing "more" menus.
- Only shows the action for non-root pages the current user can edit.
- Registers a side-by-side shell at `/admin/side-by-side/<page_id>/`.
- Registers a translation chooser at `/admin/side-by-side/choose/<page_id>/`.
- Loads the side-by-side launcher and embedded-session JavaScript globally in the Wagtail admin.

## Shell layout

- Opens the side-by-side experience in the current browser tab.
- Uses one parent shell page with one iframe per open page.
- Hides the normal Wagtail sidebar and header in the parent shell.
- Uses a compact parent toolbar with:
  - `Back`
  - `Edit`
  - preview mobile
  - preview tablet
  - preview desktop
  - `Open a translation`
- Keeps `Open a translation` aligned to the right of the toolbar.
- Keeps the shell title as `Side-by-Side` instead of including the first page title.
- Gives every iframe pane, including the first opened page, its own `Close` button.
- Shows pane titles as `<locale display name> - <page admin title>`.
- Uses a horizontal grid so panes sit side by side and can scroll horizontally.

## Translation opening

- The first page is always the origin page.
- Additional panes can only be opened for editable translations of the same Wagtail translation key.
- Already-open translations are filtered out of the chooser.
- The language chooser no longer labels the current language as `current`.
- `Open a translation` is disabled once all editable translations are already open.
- Opening a translation from the chooser adds a pane in the existing parent shell instead of navigating the whole page.
- The chooser pane can be closed independently.

## URL state

- The side-by-side shell stores the currently open translations in the URL with repeated `page` parameters.
- The shell stores the current view mode in the URL with readable values:
  - `edit`
  - `preview-mobile`
  - `preview-tablet`
  - `preview-desktop`
- Example:

  ```text
  /admin/side-by-side/5/?next=/admin/pages/5/edit/&page=5&page=4&view=preview-tablet
  ```

- The shell keeps the URL updated when panes are opened or closed.
- The shell keeps the URL updated when the view mode changes.
- Legacy comma-separated `pages=` state is not supported.
- `next` is restricted to local Wagtail admin paths.
- `next` values are kept as readable local paths rather than absolute URLs with scheme and host.

## Back behaviour

- The shell stores the admin page it was launched from as `next`.
- The `Back` button returns to that stored admin URL.
- If `next` is missing or invalid, the fallback is the origin page edit URL.
- Returning via `Back` asks embedded dirty forms to confirm first when needed.

## Embedded edit view

- Embedded edit pages detect `side_by_side=1` and `embedded=1`.
- Embedded edit pages hide normal Wagtail navigation chrome that is controlled by the parent shell.
- The Wagtail user bar is dropped for embedded side-by-side work.
- Embedded edit pages keep their default Wagtail edit forms, tabs, side panels, validation, and save actions.
- The parent shell controls high-level side-by-side behaviours instead of replacing the full edit UI.

## Edit and preview modes

- The parent toolbar can switch every open iframe between edit and preview modes.
- Preview mode uses Wagtail's existing preview side panel inside each iframe.
- Preview mode expands the preview panel to fill the iframe width and height.
- Preview mode hides the preview panel chrome that is redundant in side-by-side mode.
- Preview size buttons in the parent map to Wagtail preview sizes:
  - mobile
  - tablet
  - desktop
- Switching back to edit closes the side panel and restores the regular edit view.
- Preview recovery checks retry briefly while the Wagtail preview controller is still initialising.
- Automatic preview recovery uses Wagtail's non-alerting preview update method, so background recovery does not show the browser alert for transient preview-send failures.

## Cross-iframe synchronisation

- Edit tab changes are synchronised across all open edit iframes.
- Configured Wagtail tabs beyond `Content` and `Promote` are supported because sync is based on the tab identity in the rendered edit UI.
- Side panel state is synchronised where handled by the current side-by-side messages.
- Wagtail panel expand/collapse buttons are synchronised across iframes.
- StreamField block panel toggles are synchronised, including panels/buttons initialised after page load.
- Pending panel state is stored and applied when matching panels appear later.
- The Wagtail minimap toggle with `id="w-minimap-toggle"` is synchronised across iframes.
- Scroll alignment is synchronised by matching form markers and content paths.
- A visual aura highlights the aligned area while scrolling between panes.

## Visual alignment aura

- The aura is drawn as an overlay canvas in embedded edit pages.
- The aura tracks the currently aligned form field/section.
- The aura sits behind form content without applying broad `z-index` rules to unrelated page elements such as the minimap.
- The aura is positioned slightly higher than the target centre.
- The centre line is thicker and wavy.
- The effect includes multiple animated particles.

## Closing panes and dirty form checks

- Closing a pane checks whether the embedded form has unsaved edits.
- The dirty check uses Wagtail's unsaved-change controller when available.
- A side-by-side fallback dirty check compares form data against a baseline.
- The fallback ignores infrastructure fields such as CSRF, `next`, and side-by-side hidden submit fields.
- If the user cancels the close confirmation, a later close attempt checks again.
- The `Back` button also respects dirty form checks before leaving the side-by-side shell.

## Saving from embedded edit views

- Saving a page from an embedded side-by-side iframe redirects back to the embedded side-by-side edit URL.
- The redirect is handled through Wagtail's `after_edit_page` hook.
- The embedded save redirect is flagged with hidden form fields injected only at submit time.
- Submit-time injection avoids making every form dirty just because side-by-side metadata was added.
- The redirect target is validated to be the same page's Wagtail edit path with a query string and no external host.

## Messages

- Embedded side-by-side edit pages hide Wagtail message action buttons such as `View live` and `Edit`.
- This avoids opening regular edit/live views inside an iframe after save.
- Success and warning messages get a side-by-side dismiss button.
- Success and warning messages are automatically dismissed after a few seconds.
- Error messages remain visible and are not automatically dismissed.
- Message clearing uses Wagtail's message events when the message list becomes empty.

## Removed legacy behaviour

- Removed the old detached-window / popup workflow.
- Removed legacy permission-popup alert code.
- Removed BroadcastChannel coordination for separate browser windows.
- Removed assumptions that side-by-side opens multiple browser windows.

## Current implementation notes

- Side-by-side preserves Wagtail's default form controls as much as possible and lifts only cross-page controls into the parent shell.
- Translated pages are treated as the same page type, so tab and panel identities are expected to match across translations.
- Preview still depends on Wagtail's existing preview controller inside each iframe.
- The project currently uses query-string state for translations and view mode only, not for tab, panel, minimap, scroll, or dirty-form state.
