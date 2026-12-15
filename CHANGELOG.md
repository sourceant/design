# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Everything from 0.3.0 keeps working unchanged.

### Added

- `CodeView`, a whole file numbered and coloured by its language, with
  remarks beside a line
- `Diff` takes `path` and `change`: it then heads itself with the file and
  what changed, colours the code, shows a new file without marking every line,
  and can hide its notes
- `highlight`, `languageOf`, `rowsOf` and `statsOf`, for a screen that draws
  code itself. Needs `shiki` as a peer
- A Flowspec grammar, so `.flow` sources are coloured
- `@sourceant/design/specs`: the spec player, sequence, document, review,
  findings, code links, references and assistant, with the model they share
- `Composer`, the message box with mentions and attached files
- `Canvas`, cards in named columns with lines between the ones that relate.
  The same data draws the same picture on every visit, and a card the reader
  drags stays where it was left. Needs `@vue-flow/core` as a peer
- `CanvasCard` and `CanvasControls`, the card and the zoom buttons it uses
- `layoutLanes`, the saved-position helpers and `createEdgeRegistry`, for an
  application that builds its own canvas
- `useMemoryTypes`, the colours and descriptions of each memory type
- `--canvas-bg` and `--canvas-dot` tokens, in both themes
- Spec reader states shared by both applications: whether a spec changed
  since approval, whether fresh readers reviewed it, what waits on the Open
  tab, what the film's voice is doing, and whether a revision is read only
- `SpecReview` lists the spec's questions with Answer beside the findings,
  says when a revision is not reviewed or the review is incomplete and
  offers Review, and takes `readonly`
- `SpecRequirements`, the functional requirements list with status filters,
  rule references and scenarios to play. `SpecCode` takes `earlier` to mark
  results that belong to the approved revision
- `SpecVoice`, one notice for every narration state that leaves a film
  silent, with Billing, Settings, Narrate or Retry as fits, and
  `SpecStanding`, the notice that says which requirements reviews check

### Deprecated

- `useContextKinds`, in favour of `useMemoryTypes`, which names its fields
  `type` rather than `kind`

## [0.3.0] - 2026-09-27

Everything from 0.2.0 keeps working unchanged.

### Added

- `Table`, with cells as slots named after their column
- `GlobalSearch`, a search field opened with Ctrl or Cmd K, handed groups of
  results the application has already narrowed

## [0.2.0] - 2026-09-01

The components the dashboard kept for itself, so both surfaces can share one
set. Everything from 0.1.0 keeps working unchanged.

### Added

- `Drawer`, a panel that comes in from either side at the full height of the
  window. A modal is right for a question with an answer and wrong for work: it
  floats in the middle, it is as tall as its contents, and it covers the thing
  being worked on
- A failed read with the reason and a retry, a list placeholder that holds the
  shape of what is coming, a dismissible action error, page navigation with the
  helpers that decide which numbers to offer, themed line art, and a theme
  switch
- `useTheme`, which reads the theme off the root element so a toggle renders the
  right icon on first paint
- The severity scale and the ordered figure palette, so a severity means the
  same colour wherever it is shown

### Changed

- `Tabs` carries an icon and a count, can turn an option off, and comes in three sizes, which is what kept
  applications spelling the strip out by hand: a switcher whose options are not
  all available has to say so on the option itself
- `Loading` takes the richer spinner and can name where the work is going, which
  makes the second loading treatment unnecessary

## [0.1.0] - 2026-08-30

First release. Versioned on its own, because nothing about the components is
tied to a release of the core.

### Added

- Twenty five components shared by everything SourceAnt puts on a screen, from
  buttons, fields and modals through to the code graph, diffs and rendered
  markdown
- One set of design tokens, published as `@sourceant/design/tokens.css` and as a
  Tailwind preset, so a consumer takes the vocabulary rather than restating it
- A check that every path the package advertises actually resolves, run before
  anything is published
