---
name: FreightPilot load status on create
description: CreateLoadBody Zod schema excludes status field; loads always created as "found"
---

`CreateLoadBody` (generated from OpenAPI spec) does not include the `status` field. Loads are always inserted with `status = "found"` by default.

To set a specific status on a new load, call `PATCH /api/loads/:id/status` after creation.

**Why:** The OpenAPI spec's `CreateLoad` requestBody schema was intentionally designed without status to enforce the workflow state machine.

**How to apply:** When seeding data or building import features, always make a second PATCH call to set non-"found" statuses. The `UpdateLoadStatusBody` Zod schema accepts all 8 status values.
