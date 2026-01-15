# API Testing Guide

Curl commands for testing the authentication and member management endpoints locally.

> **Important:** All requests require the `Origin` header set to `http://localhost:8787` for Better Auth endpoints.

---

## Setup

Start the development server:

```bash
bun run dev
```

---

## Authentication

### Sign Up

```bash
curl -X POST http://localhost:8787/api/auth/sign-up/email \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:8787" \
  -c cookies.txt \
  -d '{
    "email": "admin@test.com",
    "password": "password123",
    "name": "Admin User"
  }'
```

### Sign In

```bash
curl -X POST http://localhost:8787/api/auth/sign-in/email \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:8787" \
  -c cookies.txt \
  -d '{
    "email": "admin@test.com",
    "password": "password123"
  }'
```

### Sign Out

```bash
curl -X POST http://localhost:8787/api/auth/sign-out \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt
```

### Get Session

```bash
curl -X GET http://localhost:8787/api/auth/get-session \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt
```

---

## Organization Management

### Set Active Organization

```bash
curl -X POST http://localhost:8787/api/auth/organization/set-active \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt \
  -c cookies.txt \
  -d '{"organizationId": "org-1"}'
```

### List User's Organizations

```bash
curl -X GET http://localhost:8787/api/auth/organization/list \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt
```

---

## Member Management

### List Members (Custom Endpoint)

Returns all members and pending invitations for the active organization.

**Requires:** Admin role

```bash
curl -X GET http://localhost:8787/api/members \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt
```

**Response:**

```json
{
  "members": [
    {
      "id": "member-1",
      "userId": "user-id",
      "email": "admin@test.com",
      "name": "Admin User",
      "role": "admin",
      "joinedAt": "2025-01-15T23:14:03.000Z"
    }
  ],
  "pendingInvitations": [
    {
      "id": "inv-1",
      "email": "new@test.com",
      "role": "member",
      "status": "pending",
      "expiresAt": "2025-01-22T23:14:03.000Z",
      "invitedBy": {
        "id": "user-id",
        "name": "Admin User",
        "email": "admin@test.com"
      },
      "createdAt": "2025-01-15T23:14:03.000Z"
    }
  ]
}
```

### Invite Member (Better Auth)

**Requires:** Admin role

```bash
curl -X POST http://localhost:8787/api/auth/organization/invite-member \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt \
  -d '{
    "email": "newmember@test.com",
    "role": "member"
  }'
```

### Remove Member (Better Auth)

**Requires:** Admin role

```bash
curl -X POST http://localhost:8787/api/auth/organization/remove-member \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt \
  -d '{
    "memberIdOrEmail": "member@test.com"
  }'
```

### Update Member Role (Better Auth)

**Requires:** Admin role

```bash
curl -X POST http://localhost:8787/api/auth/organization/update-member-role \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt \
  -d '{
    "memberId": "member-id",
    "role": "admin"
  }'
```

### Cancel Invitation (Better Auth)

**Requires:** Admin role

```bash
curl -X POST http://localhost:8787/api/auth/organization/cancel-invitation \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:8787" \
  -b cookies.txt \
  -d '{
    "invitationId": "invitation-id"
  }'
```

---

## Invitations

### Get Invitation Details

```bash
curl -X GET http://localhost:8787/api/invitations/{token}
```

### Accept Invitation

```bash
curl -X POST http://localhost:8787/api/invitations/{token}/accept \
  -H "Content-Type: application/json" \
  -d '{
    "name": "New User",
    "password": "password123"
  }'
```

---

## Database Seeding (Local Development)

### Create Organization

```bash
bunx wrangler d1 execute stg-archive-db --local --command "
INSERT INTO organization (id, name, slug, createdAt, metadata)
VALUES ('org-1', 'Test Company', 'test-company', strftime('%s','now') * 1000, NULL);
"
```

### Link User to Organization as Admin

Replace `USER_ID` with the actual user ID:

```bash
bunx wrangler d1 execute stg-archive-db --local --command "
INSERT INTO member (id, organizationId, userId, role, createdAt)
VALUES ('member-1', 'org-1', 'USER_ID', 'admin', strftime('%s','now') * 1000);
"
```

### Check Database

```bash
# List users
bunx wrangler d1 execute stg-archive-db --local --command "SELECT id, email, name FROM user;"

# List organizations
bunx wrangler d1 execute stg-archive-db --local --command "SELECT id, name, slug FROM organization;"

# List members
bunx wrangler d1 execute stg-archive-db --local --command "SELECT id, organizationId, userId, role FROM member;"

# List invitations
bunx wrangler d1 execute stg-archive-db --local --command "SELECT id, email, role, status FROM invitation;"
```

---

## Postman Setup

1. Import curl commands as requests
2. Enable cookies: Settings > Cookies > Enable for `localhost`
3. Add `Origin: http://localhost:8787` header to all requests
4. Run requests in order: Sign In > Set Active Org > Other endpoints
