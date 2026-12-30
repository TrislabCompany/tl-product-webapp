---
milestone: m2
title: The starter takes the framework's next features
steps: [0.2.1, 0.2.7, 0.2.9]
fixes: []
decisions: [ADR-023, ADR-009, ADR-010]
---

# M2 The starter takes the framework's next features

## Summary

After it, a new product is upgraded by agents, can have a public page and can build a UI prototype.

- **Scope:** the starter's part of the three framework steps. Each waits until the framework's part is released.
- **Not in it:** the framework's own part.
- **Data model changes:** none
- **Contracts:** none

## Acceptance scenarios

| Step | Scenario |
| --- | --- |
| 0.2.1 | A test release upgrades the starter without a person |
| 0.2.7 | The public page is readable without JavaScript in both languages |
| 0.2.9 | The prototype app starts on its port |

## What to test at UAT

- [ ] Open the public page in both languages with JavaScript off
- [ ] Start the prototype app

## Open questions

TBD
