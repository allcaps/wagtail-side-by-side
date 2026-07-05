# Wagtail Side-by-Side

## Overview

Wagtail Side-by-Side is an editing experience for multilingual Wagtail sites.

Instead of treating one language as the source and another as the translation, Wagtail Side-by-Side allows editors to edit multiple language versions of the same page simultaneously in synchronized panes.

The goal is not translation management.

The goal is parallel multilingual authoring.

Editors can compare content, structure, tone, completeness, and layout while working across languages.

## Not in scope

- Copy to translation: Use Wagtail Simple Translation
- Machine translation: Use Wagtail Translate
- Mobile -> Sorry, side-by-side works on desktop only.
# Problem

Existing translation interfaces often focus on segments and translation memory. They provide a opinionated user interface to translate fragments. 

Wagtail Side-by-Side focuses on complete page editing to author content side-by-side.

Most multilingual CMS workflows assume a source language and one or more translated languages. This works well for translation workflows but is less effective when:

- editors are fluent in multiple languages;
- content is (culturally) adapted rather than translated literally;
- multiple language versions evolve in parallel;
- content quality and consistency are more important than translation efficiency.
# Core Principles

## No source language

All languages are peers.

The interface should never use labels such as:
- Source
- Original
- Translation

Instead:
- Dutch
- English
- German
- French

Each language version is treated as an equal participant.
## Use real Wagtail edit forms

Each language pane contains a normal Wagtail page edit form.

Editors continue using:
- Draft saving
- Publishing
- Moderation workflows
- Validation
- Autosave

No custom save system is introduced.
The package enhances editing rather than replacing Wagtail's editing lifecycle.
## The shell is the canvas

The experience is built around a parent shell with multiple iframes.
Panes are arranged side-by-side across the available screen space.

Example:

NL | EN

or

NL | EN | DE

or

NL | EN | DE | FR

The vertical dimension is preserved for editing long page forms.

Panes are never stacked vertically.

Think of Wagtail side-by-side as a pane manager.

# Launch Flow

The editor starts from a normal Wagtail page.

Example: Page Actions  → Open Side-by-Side

The browser navigates to the Side-by-Side shell in the current tab.

Initial layout:

Dutch Edit | Language Chooser

The current language page opens in Side-by-Side mode.

The second pane contains a language chooser for pages within the same translation set.

After selecting English:

Dutch Edit | English Edit
# Session Model

The previous Wagtail admin URL is stored as the return target.

Leaving the Side-by-Side shell returns the editor to their original workflow.

The session exists in the shell and its embedded panes.

Communication is performed between the shell and iframes using `postMessage`.
# Language Chooser

The language chooser is a first-class pane type.

Example:

Dutch Edit | Language Chooser

Selecting a language replaces the chooser:

Dutch Edit | English Edit

Adding another language opens a new chooser pane:

Dutch Edit | English Edit | Language Chooser

Selecting German becomes:

Dutch Edit | English Edit | German Edit

The chooser only shows languages that are not already open.
# Side-by-Side Mode

Each edit pane enters a focused editing mode.

The interface removes unnecessary Wagtail chrome such as:

- Main navigation
- Explorer navigation
- Breadcrumbs
- Account controls

Only editing-related controls remain visible.

Examples:

- Page title
- Save Draft
- Publish
- Workflow actions

The focus remains on content editing.
# Parent Toolbar

The Side-by-Side shell owns the session controls.

Controls live in the parent page rather than inside individual iframes.

The toolbar includes:

- Back to the stored return target
- Edit view
- Preview mobile
- Preview tablet
- Preview desktop
- Open a translation

The "Open a translation" control is disabled when every editable translation is already open.

# Pane Management

## Open a Translation

Adds a chooser pane when another editable translation is available.

Example:

NL | EN | Language Chooser

Selecting German becomes:

NL | EN | DE

## Close Pane

Remove the current language or chooser pane from the session.

Remaining panes continue to fill the shell.

Closing an edit pane runs the same dirty-form protection as leaving the normal Wagtail edit page.

Example:

NL | EN

Close EN:

NL
# Scroll Synchronization

Scrolling is synchronized automatically.

Users cannot disable synchronization.

Synchronization is content-aware rather than pixel-based.

The system aligns matching content elements rather than matching scroll positions.

Example:

`body.hero.title`

When the Dutch version becomes active, the English, German, and French panes align to the matching content element.

This allows synchronization even when content lengths differ significantly between languages.

# Content Matching

Fields are matched using stable identifiers.

Examples:

title  
slug  
seo_title

For StreamField content, matching should preferably use block identifiers rather than visual position.

This allows synchronization even when one language contains additional content blocks.
# Visual Flow Layer

A visual layer connects related content across languages.

The purpose is to help editors understand relationships between equivalent content.

The visual layer is always enabled in Side-by-Side mode.
## Design Goals

The visual layer should feel:

- alive
- elegant
- experimental
- unobtrusive

The goal is not decoration.

The goal is visualizing content relationships.
## Content Spine

For multiple languages, connections should not create a web of lines between every language pair.

Instead, relationships are organized around an invisible content spine.

Example:

NL EN DE FR

`=== Content Spine === `

Each language connects to the active content element rather than to every other language.

This scales naturally from two to many languages.
## Future Visual Effects

Potential visualizations include:

- Bezier curve connections
- Particle streams
- Constellation-style node networks
- Flowing energy paths
- Active content gravity effects
- StreamField block portals

The active content element becomes the focal point for visual activity.
# Preview Support

Example:

Dutch Preview | English Preview

The shell can switch all edit panes into preview mode while preserving edit state.
# Technical Architecture

## Pane Types

### Origin Page

Normal Wagtail admin page.
Unmodified.
Acts as launcher and return target.

### Edit Pane

Focused Wagtail edit interface.
Participates in synchronization and visual flows.

### Language Chooser Pane

Displays available languages for the translation set.
Can be converted into an Edit Pane after language selection.

## Communication

The shell and embedded iframes communicate using `window.postMessage`.

The implementation should avoid server-side session requirements where possible.
# Philosophy

Wagtail Side-by-Side is not a translation editor.

It is a multilingual authoring environment.

The package treats language versions as peers, preserves Wagtail's existing editorial workflows, and uses synchronized panes to create a shared editing space across languages.
