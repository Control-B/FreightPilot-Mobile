---
name: Orval mutation body shape
description: Orval-generated mutations wrap body as { data: payload } not payload directly
---

Orval v8 generates mutation hooks where the body argument is wrapped: `mutate({ data: payload })`, not `mutate(payload)`.

**Why:** Orval uses a `BodyType<T>` wrapper convention. The generated `MutationBody` type is `{ data: BodyType<InputSchema> }`.

**How to apply:** When calling any Orval-generated `use{OperationId}` mutation, always wrap the body: `mutation.mutate({ data: myPayload }, callbacks)`. The TypeScript compiler will catch mismatches since `data` is a required key.
