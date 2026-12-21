---
trigger: always_on
description: Automatically apply ponytail, design-taste-frontend (tasteskill), and superpowers skills whenever the user asks to làm, update, or add features/changes in this project.
---

# Default Implementation Skills Rule (`làm`, `update`, `add`)

Whenever the user requests implementation, updates, additions, fixes, or UI/code changes — especially prompts containing **`làm`**, **`update`**, **`add`** (or equivalents like *thêm*, *sửa*, *cập nhật*, *thiết kế*, *tạo*):

Always load and run the project's workflow and skill guides before making edits:

1. **`superpowers`** (`using-superpowers`, `brainstorming`, `systematic-debugging`, `test-driven-development`, `verification-before-completion`):
   - Follow the matching `superpowers` process skill before proposing or editing code.
   - Always run concrete verification checks (unit tests if present, `client`: `npm run build` / `npx tsc --noEmit` / `npm run lint`, `server`: `npx tsc --noEmit` when changing backend code) after the final edit and confirm zero failures before reporting completion.

2. **`ponytail`** (read `.agents/skills/ponytail/SKILL.md` in the `ClassroomManagement` repo root):
   - Read callers, tests, and affected scope first.
   - Deliver the smallest complete change that solves the root cause, reusing existing codebase helpers and patterns without over-engineering or dead code.
   - Cover non-trivial new/changed logic with focused unit or assert tests while keeping validation, error handling, security, and accessibility intact.

3. **`tasteskill` / `design-taste-frontend`** (read `.agents/skills/design-taste-frontend/SKILL.md` and `.agents/skills/design-taste-frontend/references/app-screens.md` in the `ClassroomManagement` repo root):
   - For app screens and frontend UI work, follow `references/app-screens.md` (rather than the marketing-page run): deliberate alignment rails, restrained surface/accent usage, crisp typographic hierarchy, purposeful loading/feedback states, responsive behavior, and full Light/Dark theme compatibility.
