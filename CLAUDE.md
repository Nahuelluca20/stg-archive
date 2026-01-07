# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Cloudflare Workers project using the Hono web framework. The application is deployed to Cloudflare's edge network.

## Commands

- `bun run dev` - Start local development server (uses wrangler)
- `bun run deploy` - Deploy to Cloudflare Workers (with minification)
- `bun run cf-typegen` - Generate TypeScript types from wrangler config (creates `CloudflareBindings` interface)
- `bun run lint` - Check for linting/formatting issues
- `bun run lint:fix` - Auto-fix linting/formatting issues

## Architecture

- **Entry point**: `src/index.ts` - Hono application exported as default
- **Configuration**: `wrangler.jsonc` - Cloudflare Workers configuration
- **Runtime**: Cloudflare Workers (ESNext, not Node.js)

## Key Patterns

When using Cloudflare bindings (KV, R2, D1, etc.), pass `CloudflareBindings` as a generic to Hono:

```ts
const app = new Hono<{ Bindings: CloudflareBindings }>()
```

## JSX

TSConfig is set up for Hono's JSX (`jsxImportSource: "hono/jsx"`). Use `.tsx` extension for files with JSX.

## Code Quality

Always run linting after making code changes:

- `bun run lint` - Check for linting/formatting issues
- `bun run lint:fix` - Auto-fix linting/formatting issues

## Testing

Uses **Vitest** with `@cloudflare/vitest-pool-workers`. Tests run in the actual Workers runtime.

### Commands

- `bun test` - Run all tests once
- `bun test:watch` - Run tests in watch mode

### Where to Write Tests

Colocate tests with source files using `.test.ts` extension:

- `src/index.ts` → `src/index.test.ts`
- `src/routes/posts.ts` → `src/routes/posts.test.ts`

### How to Write Tests

```ts
import { describe, it, expect } from "vitest";
import app from "./index";

describe("GET /", () => {
  it("should return 200", async () => {
    const res = await app.request("/");
    expect(res.status).toBe(200);
  });
});
```

For tests with Cloudflare bindings (KV, R2, D1), use `SELF` from `cloudflare:test` and update types in `test/env.d.ts`.
