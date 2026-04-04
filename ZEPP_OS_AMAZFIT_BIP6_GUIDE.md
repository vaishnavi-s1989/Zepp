# Zepp OS – Amazfit Bip 6 Development Guide

This guide summarizes the Zepp OS framework and how to build a custom app for **Amazfit Bip 6**. Always use the official docs in `zeppos-docs/` as the source of truth before making code changes.

---

## 1. What is in this repo

- **`zeppos-docs/`** – Official Zepp OS documentation (Docusaurus). It is **documentation only**, not the SDK.
- Your **actual app** is created separately with Zeus CLI (see below) and lives in its own project folder.

---

## 2. Amazfit Bip 6 – Device facts

From [Device Basic Information](zeppos-docs/docs/reference/related-resources/device-list.mdx):

| Property | Value |
|----------|--------|
| **Latest API_LEVEL** | 4.2 |
| **Zepp OS Version** | 5.0 |
| **deviceSource** | `9765120*`, `9765121`, `10158337` (* = Mainland China) |
| **Screen shape** | Square |
| **Screen radius** | 86 |
| **Screen resolution** | **390 × 450** |
| **Physical keys** | 2 |
| **Watchface preview** | 266 × 307 |
| **SecondaryWidget** | YES |

Use **designWidth: 390** for Bip 6 in `app.json` targets. Square devices have a **64 px status bar** at the top; content starts below it.

---

## 3. Environment & tools

- **Node.js** ≥ 16 (recommended: 20 LTS via nvm).
- **Zeus CLI**: `npm i @zeppos/zeus-cli -g` → `zeus -v` to verify.
- **Editor**: VSCode recommended.
- **Simulator**: Use Zeus CLI to run and preview the app.

---

## 4. Create and run a Mini Program

```bash
# Create project (follow CLI prompts)
zeus create my-bip6-app

# Go into project
cd my-bip6-app

# Dev server: watch files, compile, refresh simulator
zeus dev
```

Then open the project in VSCode and use the simulator for live preview and console logs.

---

## 5. App structure (from docs)

Typical Device App layout:

```
.
├── app.js              # Mini Program entry
├── app.json            # Global config (appId, targets, pages, permissions, i18n)
├── assets/             # Per-target resources; subdir name = targets key
│   └── bip6/           # e.g. for target "bip6"
│       ├── icon.png
│       ├── fonts/
│       └── image/
├── page/               # Pages (one folder per page)
│   └── home/
│       ├── index.page.js    # Page logic & lifecycle
│       └── index.page.[pf].layout.js   # Style (platform/screen-specific)
├── utils/              # Helpers
├── app-widget/         # Shortcut cards (optional)
├── secondary-widget/   # SecondaryWidget (optional)
├── app-side/           # Side/companion service (optional)
└── setting/            # Settings app (optional)
```

- **Style vs logic**: Prefer separating layout/styles in `*.layout.js` and logic in `*.page.js`.
- **Screen adaptation**: Use `px()` from `@zos/utils` with `designWidth` in `app.json`; for multiple shapes, use `getDeviceInfo()` and shape-specific style objects.

---

## 6. app.json – Bip 6 target

- Use **configVersion: `"v3"`** for current features.
- In **targets**, add a key for Bip 6 (e.g. `bip6`) and:
  - **platforms**: `deviceSource`: `9765120`, `9765121`, `10158337` (add `9765120` for China variant if needed).
  - **designWidth**: `390`.
  - **module.page.pages**: List your page paths (e.g. `page/home/index`).
- The **assets** subfolder name must match the target key (e.g. `assets/bip6/`).

Example (excerpt):

```json
"targets": {
  "bip6": {
    "module": {
      "page": {
        "pages": ["page/home/index"]
      }
    },
    "platforms": [
      { "name": "bip6", "deviceSource": 9765120 },
      { "name": "bip6", "deviceSource": 9765121 },
      { "name": "bip6", "deviceSource": 10158337 }
    ],
    "designWidth": 390
  }
}
```

---

## 7. Page lifecycle & UI

- Register a page with **Page()** once per page file; configure the same path in `app.json` → targets → module.page.pages.
- Lifecycle: **onInit** → **build** (use for drawing UI) → **onDestroy**.
- Use **getCurrentPage()** to get the current page instance.
- UI: absolute coordinates; use **createWidget** from `@zos/ui` (e.g. widget.TEXT, widget.IMG). Use **px()** for sizes/positions.

---

## 8. APIs and docs location

- **Device App API**: `zeppos-docs/docs/reference/device-app-api/newAPI/` (ui, sensor, router, fs, storage, device, etc.).
- **app.json**: `zeppos-docs/docs/reference/app-json.mdx`.
- **Device list**: `zeppos-docs/docs/reference/related-resources/device-list.mdx`.
- **Best practices**: `zeppos-docs/docs/guides/best-practice/` (debug, multi-screen-adaption, code-organization, code-adaptations-for-new-devices, etc.).

Zepp OS uses **Zepp runtime APIs** only (e.g. `@zos/ui`, `@zos/sensor`, `@zos/device`). Do not assume Node.js or browser APIs exist.

---

## 9. Best practices (from docs)

- Separate **structure, style, and behavior**; keep layout in `*.layout.js`.
- Use **px()** and **designWidth** for screen adaptation; for multiple screen shapes, branch by `getDeviceInfo().screenShape`.
- Prefer **pure functions** and testable logic in `utils/` and optional test frameworks (e.g. Jest) for non-UI code.
- When adding devices: add a target in `app.json`, add matching `assets/<target>/`, and adapt layout/keys/crown if needed.

---

## 10. Quick links

- Official docs site: https://docs.zepp.com/
- Quick Start: `zeppos-docs/docs/guides/quick-start.mdx`
- Intro: `zeppos-docs/docs/intro.mdx`
- Folder structure: `zeppos-docs/docs/guides/architecture/folder-structure.mdx`
- Sample (Calories): `zeppos-docs/docs/samples/app/calories.md` (and zeppos-samples repo)

---

When in doubt, open the relevant file under `zeppos-docs/docs/` and follow the documentation before implementing or changing code.
