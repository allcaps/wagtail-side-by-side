# Wagtail Side-by-Side

## Overview

Wagtail Side-by-Side is an editing experience for multilingual Wagtail sites.

Instead of treating one language as the source and another as the translation, Wagtail Side-by-Side allows editors to edit multiple language versions of the same page simultaneously in separate synchronized windows.

The goal is not translation management.

The goal is parallel multilingual authoring.

Editors can compare content, structure, tone, completeness, and layout while working across languages.

## Not in scope

- Copy to translation -> Use Wagtail Simple Translation
- Machine translation -> Use Wagtail Translate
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

Each language window is a normal Wagtail page edit form.

Editors continue using:
- Draft saving
- Publishing
- Moderation workflows
- Validation
- Autosave

No custom save system is introduced.
The package enhances editing rather than replacing Wagtail's editing lifecycle.
## The desktop is the canvas

The experience is built around multiple browser windows.
Windows are arranged side-by-side across the available screen space.

Example:

NL | EN

or

NL | EN | DE

or

NL | EN | DE | FR

The vertical dimension is preserved for editing long page forms.

Windows are never stacked vertically.

Think of Wagtail side-by-side as a 'window manager'.

# Launch Flow

The editor starts from a normal Wagtail page.

Example: Page Actions  → Open Side-by-Side

The original Wagtail tab remains untouched.

A detached Side-by-Side session is opened.

Initial layout:

Dutch Edit | Language Chooser

The current language page opens in Side-by-Side mode.

The second window contains a language chooser for pages within the same translation set.

After selecting English:

Dutch Edit | English Edit
# Session Model

The original Wagtail tab is not part of the session.

It acts only as a launcher and safe return point.

Closing all Side-by-Side windows returns the editor to their original workflow.

The session exists only between the detached windows.

Communication is performed using browser APIs such as BroadcastChannel.
# Language Chooser

The language chooser is a first-class window type.

Example:

Dutch Edit | Language Chooser

Selecting a language replaces the chooser:

Dutch Edit | English Edit

Adding another language opens a new chooser window:

Dutch Edit | English Edit | Language Chooser

Selecting German becomes:

Dutch Edit | English Edit | German Edit

The chooser only shows languages that are not already open.
# Side-by-Side Mode

Each edit window enters a focused editing mode.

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
# The Side-by-Side Bird

Each Side-by-Side window contains a small floating bird control.

The bird is inspired by Wagtail's existing edit bird.

The bird acts as the primary Side-by-Side interaction surface.

Example menu:

🐦 Side-by-Side

- Add language    
- Move left (disabled for most left window)
- Move right (disabled for most right window)
- Close this window
- Close all windows

The bird is intentionally small and familiar to existing Wagtail users.

No separate control window is required.
# Window Management

## Move Left

Move the current language window one position to the left.

Example:

NL | EN | DE

Move DE left:

NL | DE | EN
## Move Right

Move the current language window one position to the right.
## Close This Window

Remove the current language from the session.

Remaining windows are automatically rearranged.

Example:

NL | EN | DE

Close DE:

NL | EN
## Close All Windows

Ends the Side-by-Side session.

The original Wagtail tab remains open.
# Scroll Synchronization

Scrolling is synchronized automatically.

Users cannot disable synchronization.

Synchronization is content-aware rather than pixel-based.

The system aligns matching content elements rather than matching scroll positions.

Example:

`body.hero.title`

When the Dutch version becomes active, the English, German, and French windows align to the matching content element.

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

The initial version focuses on editing.

Future versions may introduce Side-by-Side preview mode.

Example:

Dutch Preview | English Preview

The editing and preview experiences remain separate.
# Technical Architecture

## Window Types

### Origin Window

Normal Wagtail admin page.
Unmodified.
Acts only as launcher.

### Edit Window

Focused Wagtail edit interface.
Participates in synchronization and visual flows.

### Language Chooser Window

Displays available languages for the translation set.
Can be converted into an Edit Window after language selection.

## Communication

Windows communicate through browser-native mechanisms.

Examples:
- BroadcastChannel
- localStorage events
- window references

The implementation should avoid server-side session requirements where possible.
# Philosophy

Wagtail Side-by-Side is not a translation editor.

It is a multilingual authoring environment.

The package treats language versions as peers, preserves Wagtail's existing editorial workflows, and uses synchronized windows to create a shared editing space across languages.