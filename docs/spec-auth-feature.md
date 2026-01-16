# Authentication Feature Specification

## Overview

Multi-tenant authentication system for Cloudflare Workers + Hono.

**Key Features:**
- Organizations with strict data isolation
- Two roles: Admin and Member
- Email + Password authentication
- Invitation-based employee onboarding

---

## Implementation Steps

### Step 1: Install Dependencies ✅

```bash
bun add better-auth
```

> **Note:** Better Auth includes a built-in Drizzle adapter. No need for kysely.

**Files modified:**
- `package.json`

---

### Step 2: Create D1 Database ✅

```bash
bunx wrangler d1 create stg-archive-db
```

**Files modified:**
- `wrangler.jsonc` - D1 binding + nodejs_compat flag

```jsonc
{
  "compatibility_date": "2025-12-10",
  "compatibility_flags": ["nodejs_compat"],
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "stg-archive-db",
      "database_id": "026eec72-3209-494f-be07-b4e4d1f4803d",
      "migrations_dir": "db/migrations"
    }
  ],
  "vars": {
    "AUTH_URL": "http://localhost:8787"
  }
}
```

> **Important:** `nodejs_compat` flag is required for Better Auth.

---

### Step 3: Create Database Schema ✅

> **Note:** Using Drizzle ORM with Better Auth conventions. Tables use singular names and integer timestamps.

**Files created:**
- `src/db/schema/user.ts`
- `src/db/schema/session.ts`
- `src/db/schema/account.ts`
- `src/db/schema/verification.ts`
- `src/db/schema/organization.ts`
- `src/db/schema/member.ts`
- `src/db/schema/invitation.ts`
- `src/db/schema/index.ts`

**Schema (Drizzle generates SQL migrations):**

```typescript
// user.ts - Better Auth core
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("emailVerified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
});

// session.ts - Better Auth core
export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
  activeOrganizationId: text("activeOrganizationId"),
});

// account.ts - Better Auth (credentials/OAuth)
export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  password: text("password"),
  // ... other OAuth fields
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
  updatedAt: integer("updatedAt", { mode: "timestamp" }).notNull(),
});

// verification.ts - Better Auth (email verification, password reset)
export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp" }),
  updatedAt: integer("updatedAt", { mode: "timestamp" }),
});

// invitation.ts - Better Auth organization plugin
export const invitation = sqliteTable("invitation", {
  id: text("id").primaryKey(),
  organizationId: text("organizationId").notNull().references(() => organization.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: text("role"),
  status: text("status").notNull(),
  expiresAt: integer("expiresAt", { mode: "timestamp" }).notNull(),
  inviterId: text("inviterId").notNull().references(() => user.id, { onDelete: "cascade" }),
  createdAt: integer("createdAt", { mode: "timestamp" }).notNull(),
});
```

**Generate and run migrations:**
```bash
bun run db:generate
bun run db:migrate:local
```

---

### Step 4: Create Auth Types

**Files to create:**
- `src/types/auth.ts`

```typescript
export interface AuthUser {
  id: string
  email: string
  name: string | null
}

export interface AuthOrg {
  id: string
  name: string
  slug: string
  role: 'admin' | 'member'
}

export interface AuthSession {
  user: AuthUser
  organization: AuthOrg | null
  sessionId: string
}
```

---

### Step 5: Configure Better Auth Service ✅

**Files created:**
- `src/lib/auth.ts`

```typescript
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { createDb } from "../db/client";

export function createAuth(env: CloudflareBindings) {
  const db = createDb(env.DB);

  return betterAuth({
    database: drizzleAdapter(db, { provider: "sqlite" }),
    secret: env.AUTH_SECRET,
    baseURL: env.AUTH_URL,
    emailAndPassword: { enabled: true },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 60 * 5 },
    },
    plugins: [
      organization({ allowUserToCreateOrganization: false }),
    ],
  });
}
```

> **Important:** Auth instance must be created within request context (Cloudflare Workers constraint).

---

### Step 6: Create Email Service

**Files to create:**
- `src/services/email.ts`

**Add secret:**
```bash
bunx wrangler secret put RESEND_API_KEY
```

Implement:
- `sendInvitation(email, orgName, inviteUrl)`
- `sendPasswordReset(email, resetUrl)`
- `sendWelcome(email, name)`

---

### Step 7: Create Auth Middleware

**Files to create:**
- `src/middleware/auth.ts`

Implement:
- `requireAuth` - Validates session, returns 401 if invalid
- `requireOrg` - Ensures organization context exists
- `requireRole('admin')` - Checks user has admin role

---

### Step 8: Create Auth Routes ✅

**Files created:**
- `src/routes/auth.ts`

```typescript
import { Hono } from "hono";
import { createAuth } from "../lib/auth";
import type { HonoEnv } from "../types/env";

const authRoutes = new Hono<HonoEnv>();

authRoutes.on(["GET", "POST"], "/*", async (c) => {
  const auth = createAuth(c.env);
  return auth.handler(c.req.raw);
});

export default authRoutes;
```

**Better Auth provides these endpoints automatically:**

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/sign-up/email` | POST | Register with email + password |
| `/api/auth/sign-in/email` | POST | Email + password login |
| `/api/auth/sign-out` | POST | End session |
| `/api/auth/get-session` | GET | Get current user + org |
| `/api/auth/forget-password` | POST | Request reset email |
| `/api/auth/reset-password` | POST | Reset with token |
| `/api/auth/organization/*` | Various | Organization management |

---

### Step 9: Create Invitation Routes

**Files to create:**
- `src/routes/invitations.ts`

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/invitations/:token` | GET | Get invitation details |
| `/api/invitations/:token/accept` | POST | Accept + set password |

---

### Step 10: Create Member Management Routes

**Files to create:**
- `src/routes/org.ts`

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/api/org/members` | GET | Admin | List org members |
| `/api/org/members` | POST | Admin | Create employee |
| `/api/org/members/:id` | DELETE | Admin | Remove member |
| `/api/org/members/:id/role` | PATCH | Admin | Update role |

---

### Step 11: Create Rate Limiting Middleware

**Files to create:**
- `src/middleware/rate-limit.ts`

**Add KV namespace:**
```jsonc
// wrangler.jsonc
{
  "kv_namespaces": [
    { "binding": "RATE_LIMIT", "id": "<generated>" }
  ]
}
```

Implement: 5 login attempts per 15 minutes per IP.

---

### Step 12: Mount Routes in Main App ✅

**Files modified:**
- `src/index.ts`

```typescript
import { Hono } from "hono";
import { cors } from "hono/cors";
import authRoutes from "./routes/auth";
import type { HonoEnv } from "./types/env";

const app = new Hono<HonoEnv>();

// CORS for React frontend
app.use("/api/*", cors({
  origin: ["http://localhost:5173"],
  credentials: true,
}));

// Auth routes (Better Auth handles all endpoints)
app.route("/api/auth", authRoutes);

app.get("/", (c) => c.text("Hello Hono!"));

export default app;
```

> **Note:** Additional middleware (requireAuth, requireOrg, requireRole) and protected routes will be added in future steps.

---

### Step 13: Add Data Isolation to Reservations

**Files to modify:**
- Reservation queries/handlers

Add `organization_id` column to reservations table and filter all queries by the current organization from session.

```sql
ALTER TABLE reservations ADD COLUMN organization_id TEXT NOT NULL;
CREATE INDEX idx_reservations_org ON reservations(organization_id);
```

---

### Step 14: Create System Admin Seed Script

**Files to create:**
- `scripts/seed-admin.ts`

Script to:
1. Create an organization
2. Create the first admin user
3. Link user to organization with admin role

Run via:
```bash
bunx wrangler d1 execute stg-archive-db --local --command="..."
```

---

### Step 15: Add Wrangler Secrets

**For local development:**
Create `.dev.vars` file (gitignored):
```
AUTH_SECRET=your-development-secret-at-least-32-characters-long
```

**For production:**
```bash
bunx wrangler secret put AUTH_SECRET
bunx wrangler secret put RESEND_API_KEY  # (when email is implemented)
```

---

## Verification Checklist

- [ ] Create test organization via seed script
- [ ] Create first admin user
- [ ] Login as admin, verify session cookie set
- [ ] Create employee invitation
- [ ] Check invitation email received (Resend dashboard)
- [ ] Accept invitation, set password
- [ ] Login as employee
- [ ] Verify employee can view reservations
- [ ] Verify employee cannot delete reservations (403)
- [ ] Verify admin can delete reservations
- [ ] Create second organization
- [ ] Verify org A cannot see org B's data
- [ ] Test password reset flow
- [ ] Test rate limiting (6th login attempt blocked)

---

## File Structure Summary

```
src/
├── index.ts                 # Main app + CORS + route mounting ✅
├── db/
│   ├── client.ts            # Drizzle client factory ✅
│   └── schema/
│       ├── index.ts         # Schema exports ✅
│       ├── user.ts          # User table ✅
│       ├── session.ts       # Session table ✅
│       ├── account.ts       # Account table ✅
│       ├── verification.ts  # Verification table ✅
│       ├── organization.ts  # Organization table ✅
│       ├── member.ts        # Member table ✅
│       └── invitation.ts    # Invitation table ✅
├── lib/
│   └── auth.ts              # Better Auth configuration ✅
├── routes/
│   └── auth.ts              # Better Auth route handler ✅
├── middleware/
│   ├── auth.ts              # requireAuth, requireOrg, requireRole (pending)
│   └── rate-limit.ts        # Login rate limiting (pending)
├── services/
│   └── email.ts             # Resend integration (pending)
└── types/
    └── env.d.ts             # HonoEnv, CloudflareBindings extension ✅
scripts/
└── seed-admin.ts            # (pending)
```

---

## Security Checklist

- [ ] Cookies: HttpOnly, Secure, SameSite=Strict
- [ ] Password hashing via Better Auth (Workers-compatible)
- [ ] Rate limiting on login endpoint
- [ ] Invitation tokens expire in 7 days
- [ ] Password reset tokens expire in 1 hour
- [ ] All reservation queries filter by organization_id
- [ ] Admin-only actions properly protected
