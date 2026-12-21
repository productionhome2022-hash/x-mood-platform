> **HISTORICAL BRAND POLICY — CLAUSE-SPECIFIC SUPERSESSION — 11 DECEMBER 2026:** This 8 December policy is retained as evidence of the approved brand direction. Article 81 supersedes only provisions that conflict with its exact identity rules: `X-MOOD PLATFORM` in English only, the original complete platform logo as the sole platform/app-icon artwork, no standalone-symbol substitute, and the protected original cinematic assets. Any other previously approved placement, legibility, accessibility or usage rule remains supplemental where Article 81 is silent and it has not been withdrawn or superseded by a later explicit Super Owner decision. The current Constitution controls.

---


# X-MOOD PLATFORM — Official Logo and Brand Usage Policy

**Effective date:** 8 December 2026  
**Authority:** Super Owner  
**Status:** Approved implementation policy under the X-MOOD PLATFORM Supreme Constitution  
**Scope:** All platform products, applications, interfaces, services, repositories, contracts, agreements, forms, reports, legal documents, communications and branded materials.

## 1. Canonical brand lockup

The user-supplied approved logo artwork is the official visual identity reference for X-MOOD PLATFORM. The canonical brand lockup consists of the complete logo artwork displayed alongside the exact official platform name:

**X-MOOD PLATFORM**

The logo and the full official name form one inseparable identity unit in every branded placement. Always display the complete logo together with the full name, in the same visual grouping and with clear visual association. The name must not be omitted, abbreviated, translated, or replaced by a symbol.

## 2. Prohibited standalone use

- Never display the logo, emblem, infinity mark, symbol, app icon, favicon, watermark or extracted mark as the only brand identifier without the adjacent full name **X-MOOD PLATFORM**.
- Never use the symbol-only derivative as a substitute for the full logo-and-name lockup in documents, contracts, agreements, headers, footers, application chrome, login screens, landing pages or marketing materials.
- App icons, favicons and compact assets may be derived from the approved artwork for technical rendering, but any branded placement or accompanying product/document surface must visibly identify the platform with the full official name. A standalone icon file is an asset derivative, not permission to use a standalone symbol as the platform identity.
- Do not introduce alternative spellings, substitute marks, new colors, altered gradients, changed proportions, or a replacement infinity construction.

## 3. Artwork integrity

Preserve the supplied artwork's composition, upper X emblem, neon blue/cyan/purple/pink/orange gradients, luminous effects, typography, X-MOOD wordmark, infinity construction representing OO, and PLATFORM line. Do not redraw, reinterpret, recolor, stretch, crop essential artwork, or separate the infinity mark from the wordmark in a way that changes the identity. Maintain aspect ratio and sufficient contrast and resolution.

## 4. Required placements

The full logo-and-name lockup is required, where the platform identity is presented, across:
- Web, PWA, Android, iOS, desktop, tablet and mobile application surfaces.
- Login, registration, home, navigation, profile, settings, support and service screens.
- Contracts, agreements, legal forms, templates, signed documents, PDF exports and document archives.
- README files, governance documents, technical documentation, reports and official correspondence.
- Advertising, campaign materials, creator/media materials, presentations and public announcements.
- Headers, footers, print materials and other branded surfaces.

For narrow layouts, scale the complete lockup proportionally or use a responsive arrangement that keeps the full name visibly adjacent. Do not solve space constraints by removing the name.

## 5. Canonical asset names and implementation

The two required derivative asset names are:
- `Xmodule platform logo web.webp` — complete logo artwork.
- `Xmodule platform symbol web.webp` — symbol derivative, for technical/icon construction only and never as a standalone brand lockup.

The complete logo asset must be paired with the exact text `X-MOOD PLATFORM` wherever it is presented as the platform identity. Any derivative must be generated from the approved source artwork and preserve its identity characteristics.

## 6. Governance and verification

This policy is an implementation rule under the Supreme Constitution and the explicit Super Owner direction dated 8 December 2026. It supplements the constitution's official-name, visual-identity and application-wide scope provisions; it does not replace or weaken them.

Before a screen, document template, contract template, export, application package or branded release is considered complete, verify that:
1. The approved logo artwork is used without unauthorized alteration.
2. The exact full name `X-MOOD PLATFORM` is visibly adjacent.
3. The logo and name form one recognizable lockup.
4. No symbol-only branded placement has been introduced.
5. The correct light/dark/system asset variant and responsive sizing rules are respected.
6. The asset paths and actual files have been verified in the relevant repository and build output.

Any exception, redesign, alternate logo, or change to this policy requires explicit, documented approval from Super Owner. A technical icon derivative does not create an exception to the adjacent-name rule.

## 7. Verified implementation references

The primary repository implementation currently uses these exact paths:
- Complete approved artwork: `assets/Xmodule platform logo web.webp`
- Symbol derivative for technical construction only: `assets/Xmodule platform symbol web.webp`
- Shared Flutter logo/name component: `lib/widgets/platform_brand_lockup.dart`
- PWA icon artwork derived from the complete logo: `web/icons/x-mood-192.svg` and `web/icons/x-mood-512.svg`
- Typography follows the later adaptive system-font direction: use the device/browser default or the user's available system choice first, then Arabic fallbacks (`Noto Sans Arabic`, `Noto Naskh Arabic`, `Tahoma`, `Arial`, and generic sans-serif) as available. `IBM Plex Sans Arabic` is not a required or globally forced family.

The shared component must continue to render the complete approved logo next to the exact full name. It must not substitute an unrelated icon if the artwork fails to load. A failed load is surfaced as an asset error, not silently replaced by a different mark.
