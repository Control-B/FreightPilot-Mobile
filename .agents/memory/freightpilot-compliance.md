---
name: FreightPilot compliance field names
description: Compliance table uses itemType not documentType; auto-seeded on driver creation
---

The `compliance_items` table uses `itemType` as the column name (not `documentType`).

When a driver is created, 7 compliance stubs are auto-inserted (all status="missing"):
`insurance`, `w9`, `mc_authority`, `dot_authority`, `factoring_letter`, `registration`, `driver_license`

**Why:** The DB schema was written to use `itemType` as a generic field, but some UI code (pre-built by design subagent) expected `documentType`. Always use `item.itemType` in frontend pages.

**How to apply:** When displaying compliance item type, use `item.itemType || item.documentType || "Document"`.
