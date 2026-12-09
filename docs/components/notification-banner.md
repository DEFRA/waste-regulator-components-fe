---
layout: default
title: Notification banner
---

# Notification banner

The notification banner stylesheet keeps GOV.UK notification banners in the standard GDS colours, and adds a cancelled variant.

---

## When to use this component

Use `govukNotificationBanner` as normal:

- default banner: GDS blue
- `type: "success"`: GDS green
- `classes: "wrc-notification-banner--cancelled"`: dark grey, when a certificate or statement has been cancelled

---

## How it works

GOV.UK Frontend colours the default banner with `--govuk-brand-colour`. Services using this design system set that to Defra green, so this stylesheet resets it to GDS blue (`#1d70b8`) inside `.govuk-notification-banner` only. The rest of the page keeps the Defra brand colour.

GOV.UK Frontend has no cancelled banner, so `.wrc-notification-banner--cancelled` uses legacy GOV.UK dark grey (`#505a5f`).

---

## Stylesheet import

Included automatically via `dist/wrc/components/_index.scss` (or imported individually via `@use '@defra/waste-regulator-components-fe/dist/wrc/components/notification-banner';`).
