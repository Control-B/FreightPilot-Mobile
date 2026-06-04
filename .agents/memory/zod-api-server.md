---
name: Zod import in api-server routes
description: api-server has no direct zod dep — use generated schemas from @workspace/api-zod instead of inline z.object()
---

The `@workspace/api-server` package does not declare `zod` in its dependencies. Attempting `import { z } from "zod"` or `import { z } from "zod/v4"` produces TS2307.

**Why:** The workspace manages zod as a root devDependency for lib packages (api-zod, db). Route handlers should use the already-generated Orval Zod schemas.

**How to apply:** For request body validation in route handlers, import the matching `{OperationId}Body` schema from `@workspace/api-zod`. For example, `POST /load-board/config` with operationId `upsertLoadBoardConfig` → import `UpsertLoadBoardConfigBody`. If no schema is generated yet (new endpoint), add it to the OpenAPI spec and run codegen first.
