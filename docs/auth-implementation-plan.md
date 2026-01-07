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

## Database Schema (D1)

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

-- Organization Members (roles: admin, member)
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

-- Invitations (for employee setup links)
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
```

**Data isolation**: Add `organization_id` to `reservations` table. All queries must filter by org.

---

## API Endpoints

### Auth (Public)
| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/login` | Email + password login |
| POST | `/api/auth/logout` | End session |
| POST | `/api/auth/forgot-password` | Request reset email |
| POST | `/api/auth/reset-password` | Reset with token |
| GET | `/api/auth/me` | Get current user + org |

### Invitations (Public for accepting)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/invitations/:token` | Get invitation details |
| POST | `/api/invitations/:token/accept` | Accept + set password |

### User Management (Admin only)
| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/org/members` | List org members |
| POST | `/api/org/members` | Create employee (sends setup email) |
| DELETE | `/api/org/members/:id` | Remove member |
| PATCH | `/api/org/members/:id/role` | Update role |

### System Admin (CLI/DB only)
- Create organizations directly in D1
- Create first admin user via seed script

---

## File Structure

```
src/
├── index.ts                 # Main app + route mounting
├── middleware/
│   ├── auth.ts              # requireAuth, requireRole, requireOrg
│   └── rate-limit.ts        # Login rate limiting
├── routes/
│   ├── auth.ts              # Login, logout, password reset
│   ├── org.ts               # Member management (admin)
│   └── invitations.ts       # Accept invitation flow
├── services/
│   ├── auth.ts              # Better Auth config
│   ├── email.ts             # Resend integration
│   └── session.ts           # Session helpers
├── db/
│   └── schema.sql           # D1 schema
└── types/
    └── auth.ts              # AuthUser, AuthOrg, AuthSession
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

## Dependencies to Add

```json
{
  "better-auth": "^1.x",
  "better-auth-cloudflare": "^1.x",
  "kysely": "^0.27.x",
  "kysely-d1": "^0.3.x",
  "resend": "^4.x"
}
```

---

## Wrangler Config Updates

```jsonc
{
  "d1_databases": [{ "binding": "DB", "database_name": "stg-archive-db" }],
  "kv_namespaces": [{ "binding": "SESSION_CACHE", "id": "..." }]
  // Secrets: RESEND_API_KEY, SESSION_SECRET, SYSTEM_ADMIN_KEY
}
```

---

## Security Measures

- HttpOnly, Secure, SameSite=Strict cookies
- Rate limiting: 5 login attempts per 15 min per IP
- Password hashing handled by Better Auth (Workers-compatible)
- Mandatory org_id in all data queries
- Short-lived invitation tokens (7 days)

---

## Implementation Steps

1. **Setup D1 + Schema**: Create database, run migrations
2. **Install Better Auth**: Configure with D1 adapter
3. **Auth Routes**: Login, logout, password reset
4. **Middleware**: requireAuth, requireOrg, requireRole
5. **Invitation System**: Admin creates employee -> email with setup link
6. **Member Management**: CRUD for org admins
7. **Data Isolation**: Add org_id to reservations, update all queries
8. **Resend Integration**: Invitation and password reset emails
9. **Rate Limiting**: Protect login endpoint
10. **System Admin Script**: Seed script to create orgs + first admin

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
