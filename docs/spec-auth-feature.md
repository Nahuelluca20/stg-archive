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

### Step 1: Install Dependencies

```bash
bun add better-auth better-auth-cloudflare kysely kysely-d1 resend
```

**Files to modify:**
- `package.json`

---

### Step 2: Create D1 Database

```bash
bunx wrangler d1 create stg-archive-db
```

**Files to modify:**
- `wrangler.jsonc` - Add D1 binding

```jsonc
{
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "stg-archive-db",
      "database_id": "<generated-id>"
    }
  ]
}
```

---

### Step 3: Create Database Schema

**Files to create:**
- `src/db/schema.sql`

```sql
-- Organizations (Tenants)
CREATE TABLE organizations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

-- Users
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    email_verified INTEGER DEFAULT 0,
    password_hash TEXT NOT NULL,
    name TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Organization Members
CREATE TABLE organization_members (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    user_id TEXT NOT NULL REFERENCES users(id),
    role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
    created_at TEXT DEFAULT (datetime('now')),
    UNIQUE (organization_id, user_id)
);

-- Sessions
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    organization_id TEXT REFERENCES organizations(id),
    expires_at TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
);

-- Invitations
CREATE TABLE invitations (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id),
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
    token TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id),
    accepted_at TEXT
);

-- Password Reset Tokens
CREATE TABLE password_reset_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id),
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT
);

-- Indexes
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_org_members_org ON organization_members(organization_id);
CREATE INDEX idx_org_members_user ON organization_members(user_id);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_invitations_token ON invitations(token);
```

**Run migration:**
```bash
bunx wrangler d1 execute stg-archive-db --local --file=src/db/schema.sql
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

### Step 5: Configure Better Auth Service

**Files to create:**
- `src/services/auth.ts`

Configure Better Auth with:
- D1 database adapter (kysely-d1)
- Email + password provider
- Session management
- Organization plugin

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

### Step 8: Create Auth Routes

**Files to create:**
- `src/routes/auth.ts`

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/auth/login` | POST | Email + password login |
| `/api/auth/logout` | POST | End session |
| `/api/auth/me` | GET | Get current user + org |
| `/api/auth/forgot-password` | POST | Request reset email |
| `/api/auth/reset-password` | POST | Reset with token |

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

### Step 12: Mount Routes in Main App

**Files to modify:**
- `src/index.ts`

```typescript
import { Hono } from 'hono'
import { requireAuth, requireOrg, requireRole } from './middleware/auth'
import authRoutes from './routes/auth'
import orgRoutes from './routes/org'
import invitationRoutes from './routes/invitations'

const app = new Hono<{ Bindings: CloudflareBindings }>()

// Public routes
app.route('/api/auth', authRoutes)
app.route('/api/invitations', invitationRoutes)

// Protected routes
app.use('/api/org/*', requireAuth, requireOrg)
app.use('/api/org/members/*', requireRole('admin'))
app.route('/api/org', orgRoutes)

// Reservation routes (existing) - add protection
app.use('/api/reservations/*', requireAuth, requireOrg)
app.delete('/api/reservations/:id', requireRole('admin'))

export default app
```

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

```bash
bunx wrangler secret put RESEND_API_KEY
bunx wrangler secret put SESSION_SECRET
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
├── index.ts
├── db/
│   └── schema.sql
├── middleware/
│   ├── auth.ts
│   └── rate-limit.ts
├── routes/
│   ├── auth.ts
│   ├── org.ts
│   └── invitations.ts
├── services/
│   ├── auth.ts
│   └── email.ts
└── types/
    └── auth.ts
scripts/
└── seed-admin.ts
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
