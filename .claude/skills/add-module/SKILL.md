---
name: add-module
description: Add a product module to this app — a runtime project and its Contracts project under src/Modules/<Name>, with its own database schema, its own migrations, a load order of 1000 or more, a permission, a first endpoint, its tests, and the lines that register it; the boundary tests then check that modules talk only through Contracts. Use when the user asks for a new module, a new bounded context, or a part of the product that other parts must use through a public interface.
metadata:
  owner: template-webapp
  ownership: shared
---

# add-module

A pointer, so that Claude Code lists this skill: it finds skills only in `.claude/skills/`. Read [.agents/skills/add-module/SKILL.md](../../../.agents/skills/add-module/SKILL.md) and follow it exactly. That file is the skill; edit it, not this one. `pnpm --dir web test` checks that the front matter of both is the same.
