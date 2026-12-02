# Change Log

## v2.0.14

- Added distinct colors for bundles, release names, statuses, paths, finding types, and search matches.
- Added native Apply-update messaging for packaged macOS apps.
- Improved update replacement feedback.

## v2.0.13

- Fixed update checking that returned GitHub API HTTP 403 errors.
- Added public release redirect resolution instead of unauthenticated API lookup.
- Improved native and browser update lookup reliability.

## v2.0.12

- Refined the app typography hierarchy.
- Improved heading, label, description, bundle, result, and modal text styling.
- Added better contrast and spacing for a clearer, more polished text presentation.

## v2.0.11

- Fixed ZIP and file loading errors caused by the missing bundle inventory renderer.
- Added Rigoliman bundle support.
- Updated expected-bundle inventory and guidance.

## v2.0.10

- Restored the complete application stylesheet after the visual override file became incomplete.
- Repaired the header, sidebar, checker, terminal, modal, and footer layout.

## v2.0.9

- Fixed automatic update Apply sequencing so success is reported before replacement starts.
- Improved macOS app replacement and relaunch handling.

## v2.0.8

- Fixed the macOS Swift launcher build used by GitHub Releases.
- Improved public updater release packaging.
- Preserved the polished 2.0.7 interface.

## v2.0.7

- Visually redesigned the interface with softer surfaces, clearer hierarchy, and refined spacing.
- Improved navigation, drop-zone, button, card, and modal interactions.
- Updated typography, borders, shadows, and hover states for a cleaner appearance.

## v2.0.6

- Cleaned up the top header and main workspace spacing.
- Removed redundant header text for a clearer interface.
- Prepared the app for public GitHub update delivery.

## v2.0.5

- Fixed the local update server startup race.
- Added automatic retries before loading the bundled server.
- Added browser-side GitHub update checking when the local server is unavailable.

## v2.0.4

- Made the bundle drop box clickable to open the file chooser.
- Improved update search errors for private repositories and missing release packages.
- Added clearer update-server and network failure messages.

## v2.0.3

- Added a top-left Check for update button.
- Added a centered, dimmed update dialog with update status and changelog.
- Improved update search diagnostics for private and unavailable update sources.

## v2.0.2

- Added a top-bar What's New button and release-notes panel.
- Added a visible feature specifically for testing automatic app updates.

## v2.0.1

- Restored the cog-wheel update menu and update buttons.
- Fixed applying GitHub releases from packaged macOS applications.
- Removed the temporary Jira panel.

## v2.0.0

- Updated the packaged macOS app with all recent checker, Jira, bundle inventory, cog-wheel update, and changelog features.
- Fixed update status detection for packaged applications that are not Git checkouts.
- Updated macOS bundle metadata to v2.0.0.
- Temporarily removed the Jira panel from the interface.

## Unreleased

- Fixed the macOS universal build workflow for Apple Silicon and Intel Macs.
- Fixed macOS executable packaging, universal architecture support, and ad-hoc code signing.
- Added macOS quarantine recovery instructions.
- Added automatic macOS executable update checks.
- Added automatic packaged-app replacement and restart.
- Added a first-launch-after-update change log popup.
- Added a macOS release build workflow.

## v1.0.7

- Added bundle inventory with missing and empty-file states.
- Added Jira JQL search and file-content comparison.
- Added startup and configuration false-positive filtering.
- Added GitHub update checks, in-app updates, version rollback, and change log viewing.

## Release format

Add a heading for each release, for example:

```markdown
## v1.0.8

- Added a new feature.
- Fixed a bug.
- Improved validation.
```
