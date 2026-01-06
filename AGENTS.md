# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Cloudflare Workers project using the Hono web framework. The application is deployed to Cloudflare's edge network.

## Commands

- `npm run dev` - Start local development server (uses wrangler)
- `npm run deploy` - Deploy to Cloudflare Workers (with minification)
- `npm run cf-typegen` - Generate TypeScript types from wrangler config (creates `CloudflareBindings` interface)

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
