---
name: FreightPilot auth token wiring
description: How Bearer token auth flows from localStorage to every API call
---

The `setAuthTokenGetter` function from `@workspace/api-client-react` must be called in `main.tsx` (before the React tree mounts) to wire up token injection for all generated API hooks:

```ts
setAuthTokenGetter(() => localStorage.getItem("freightpilot_token"));
```

**Why:** The `customFetch` in `lib/api-client-react` checks a module-level getter before each request. If it's set in a React component (e.g., auth context), it only runs after render, causing the first API call to be unauthenticated.

**How to apply:** Any time you add new auth flows or OAuth tokens, set the getter in `main.tsx` before `createRoot().render()`.
