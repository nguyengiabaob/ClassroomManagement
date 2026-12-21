---
trigger: always_on
description: Do not write inline <svg> tags to render UI icons; reuse the installed icon package (lucide-react).
---

# No Inline `<svg>` For UI Icons

Whenever adding or updating UI components, controls, links, buttons, or badges:

- **Do NOT use inline `<svg>` / `<path>` tags (in JSX or HTML strings) to create UI icons.**
- **Always use existing icon components** from the icon package already installed in `client/package.json`:
  - `lucide-react` (e.g., `ExternalLink`, `ChevronDown`, `ChevronUp`, `Search`)
- Verify the exported symbol exists in the installed `lucide-react` version before importing it; do not hand-roll raw `<svg>` icon markup as a shortcut.
- **Scope note:** This rule applies to UI icons only — diagram/chart generators and existing `.svg` image files remain valid.
