# Authentication System Implementation Plan

## Summary

Multi-tenant auth system for Cloudflare Workers + Hono with:
- **Organizations** with strict data isolation
- **Two roles**: Admin (manage users, delete data) and Member (view/search/upload)
- **Email + Password** authentication via Resend

## Recommended Approach: Better Auth

After researching options (custom, Lucia, Clerk/WorkOS), **Better Auth** is recommended because:

| Criteria | Better Auth | Custom | Lucia | Clerk |
|----------|-------------|--------|-------|-------|
| D1 Support | Native | Manual | Adapter (hashing issues) | N/A |
| Multi-tenant | Built-in | Manual | Manual | Built-in |
| Password Hashing | Handled | Complex in Workers | Complex | Handled |
| Dev Time | ~1 week | 3-4 weeks | 2 weeks | 1-2 days |
| Cost | Free | Free | Free | $$$$ |

**How other SaaS companies handle this**: Notion, Linear, and Vercel all use session-based auth with workspace/team isolation, invitation-based onboarding, and role-based access control within tenants.

---

## Database Schema (D1) - Better Auth Format

> **Note:** Schema uses Better Auth conventions with Drizzle ORM. Tables use singular names and integer timestamps.

```sql
-- Users (Better Auth core)
CREATE TABLE user (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    emailVerified INTEGER NOT NULL DEFAULT 0,
    image TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
);

-- Sessions (Better Auth core)
CREATE TABLE session (
    id TEXT PRIMARY KEY,
    expiresAt INTEGER NOT NULL,
    token TEXT UNIQUE NOT NULL,
    ipAddress TEXT,
    userAgent TEXT,
    userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL,
    activeOrganizationId TEXT
);

-- Accounts (Better Auth - stores credentials/OAuth)
CREATE TABLE account (
    id TEXT PRIMARY KEY,
    accountId TEXT NOT NULL,
    providerId TEXT NOT NULL,
    userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
    accessToken TEXT,
    refreshToken TEXT,
    idToken TEXT,
    accessTokenExpiresAt INTEGER,
    refreshTokenExpiresAt INTEGER,
    scope TEXT,
    password TEXT,
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
);

-- Verification (Better Auth - email verification, password reset)
CREATE TABLE verification (
    id TEXT PRIMARY KEY,
    identifier TEXT NOT NULL,
    value TEXT NOT NULL,
    expiresAt INTEGER NOT NULL,
    createdAt INTEGER,
    updatedAt INTEGER
);

-- Organizations (Better Auth organization plugin)
CREATE TABLE organization (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    logo TEXT,
    createdAt INTEGER NOT NULL,
    metadata TEXT
);

-- Members (Better Auth organization plugin)
CREATE TABLE member (
    id TEXT PRIMARY KEY,
    organizationId TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
    userId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    createdAt INTEGER NOT NULL
);

-- Invitations (Better Auth organization plugin)
CREATE TABLE invitation (
    id TEXT PRIMARY KEY,
    organizationId TEXT NOT NULL REFERENCES organization(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    role TEXT,
    status TEXT NOT NULL,
    expiresAt INTEGER NOT NULL,
    inviterId TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
    createdAt INTEGER NOT NULL
);
```

**Data isolation**: Add `organization_id` to `reservations` table. All queries must filter by org.

---

## API Endpoints (Better Auth)

> **Note:** Better Auth provides these endpoints automatically at `/api/auth/*`

### Auth (Public)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/sign-up/email` | Register with email + password |
| POST | `/api/auth/sign-in/email` | Email + password login |
| POST | `/api/auth/sign-out` | End session |
| GET | `/api/auth/get-session` | Get current user + org |
| POST | `/api/auth/forget-password` | Request reset email |
| POST | `/api/auth/reset-password` | Reset with token |

### Organization (Better Auth plugin)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/organization/create` | Create organization |
| GET | `/api/auth/organization/list` | List user's organizations |
| POST | `/api/auth/organization/set-active` | Set active organization |
| POST | `/api/auth/organization/invite-member` | Invite member to org |
| POST | `/api/auth/organization/accept-invitation` | Accept invitation |
| GET | `/api/auth/organization/get-members` | List org members |
| POST | `/api/auth/organization/remove-member` | Remove member |
| POST | `/api/auth/organization/update-member-role` | Update role |

### System Admin (CLI/DB only)
- Create organizations directly in D1
- Create first admin user via seed script

---

## File Structure

```
src/
├── index.ts                 # Main app + route mounting + CORS
├── db/
│   ├── client.ts            # Drizzle client factory
│   └── schema/
│       ├── index.ts         # Schema exports
│       ├── user.ts          # User table (Better Auth)
│       ├── session.ts       # Session table (Better Auth)
│       ├── account.ts       # Account table (Better Auth)
│       ├── verification.ts  # Verification table (Better Auth)
│       ├── organization.ts  # Organization table
│       ├── member.ts        # Member table
│       └── invitation.ts    # Invitation table
├── lib/
│   └── auth.ts              # Better Auth configuration
├── routes/
│   └── auth.ts              # Better Auth route handler
├── middleware/
│   ├── auth.ts              # requireAuth, requireRole, requireOrg (pending)
│   └── rate-limit.ts        # Login rate limiting (pending)
├── services/
│   └── email.ts             # Resend integration (pending)
└── types/
    └── env.d.ts             # HonoEnv, CloudflareBindings extension
```

---

## Middleware Pattern

```typescript
// Protect routes by role
app.use('/api/org/*', requireAuth, requireOrg)
app.use('/api/org/members/*', requireRole('admin'))
app.use('/api/reservations/*', requireAuth, requireOrg)

// Delete reservation - admin only
app.delete('/api/reservations/:id', requireRole('admin'), deleteHandler)
```

---

## Dependencies

```json
{
  "better-auth": "^1.4.x"
}
```

> **Note:** Better Auth includes a built-in Drizzle adapter. No need for kysely - we use the existing Drizzle ORM setup. Resend will be added later for email functionality.

---

## Wrangler Config Updates

```jsonc
{
  "compatibility_date": "2025-12-10",
  "compatibility_flags": ["nodejs_compat"],
  "d1_databases": [{ "binding": "DB", "database_name": "stg-archive-db" }],
  "vars": {
    "AUTH_URL": "http://localhost:8787"
  }
  // Secrets (via wrangler secret put): AUTH_SECRET, RESEND_API_KEY
}
```

> **Important:** `nodejs_compat` flag is required for Better Auth's async_hooks dependency.

---

## Security Measures

- HttpOnly, Secure, SameSite=Strict cookies
- Rate limiting: 5 login attempts per 15 min per IP
- Password hashing handled by Better Auth (Workers-compatible)
- Mandatory org_id in all data queries
- Short-lived invitation tokens (7 days)

---

## Implementation Steps

1. ✅ **Setup D1 + Drizzle Schema**: Database created, Drizzle ORM configured
2. ✅ **Install Better Auth**: Configured with Drizzle adapter + organization plugin
3. ✅ **Auth Routes**: Better Auth handles all `/api/auth/*` endpoints automatically
4. ✅ **Middleware**: requireAuth, requireOrg, requireRole
5. ✅ **Invitation System**: Admin creates employee -> email with setup link 
6. ✅ **Member Management**: Use Better Auth organization plugin endpoints
7. ✅ **Data Isolation**: Created reservation/passenger/paymentMethod schemas with organizationId
8. ✅ **Resend Integration**: Password reset wired to Better Auth sendResetPassword hook
9. ✅ **Rate Limiting**: KV-based rate limiting on login (5/15min) and forgot-password (3/15min)
10. **System Admin Script**: Seed script to create orgs + first admin (pending)

---

## Verification

1. Create test organization via D1 seed script
2. Create first admin user
3. Login as admin, verify session cookie
4. Create employee invitation, check email received
5. Accept invitation, set password, login as employee
6. Verify employee can view reservations but not delete
7. Verify admin can delete reservations
8. Verify org A cannot see org B's data
9. Test password reset flow
10. Test rate limiting on login
