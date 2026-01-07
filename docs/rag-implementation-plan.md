# RAG System Implementation Plan

## Overview

A RAG (Retrieval-Augmented Generation) system for tour reservations that:
1. Receives photos of reservation forms
2. Uses Anthropic Claude Vision to extract structured data
3. Stores data in D1 (SQLite) for structured queries
4. Generates embeddings with Cloudflare Workers AI for semantic search
5. Stores embeddings in Vectorize for RAG queries
6. Stores original images in R2

---

## Architecture

```
┌─────────────┐     ┌─────────────────┐     ┌──────────────────────┐
│   Client    │────▶│  Hono API       │────▶│  Anthropic Vision    │
│  (Photo)    │     │  (CF Worker)    │     │  (Extract JSON)      │
└─────────────┘     └─────────────────┘     └──────────────────────┘
                            │                         │
                            ▼                         ▼
                    ┌───────────────┐         ┌──────────────┐
                    │     R2        │         │  Structured  │
                    │ (Store Image) │         │    Data      │
                    └───────────────┘         └──────────────┘
                                                      │
                            ┌─────────────────────────┴─────────────────────────┐
                            ▼                                                   ▼
                    ┌───────────────┐                                   ┌───────────────┐
                    │      D1       │                                   │  Workers AI   │
                    │   (SQLite)    │                                   │ (Embeddings)  │
                    └───────────────┘                                   └───────────────┘
                                                                                │
                                                                                ▼
                                                                        ┌───────────────┐
                                                                        │   Vectorize   │
                                                                        │  (RAG Search) │
                                                                        └───────────────┘
```

---

## Tech Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Web Framework | Hono | API routes and middleware |
| Runtime | Cloudflare Workers | Edge computing |
| LLM (Vision) | Anthropic Claude 3.5 Sonnet | Extract data from photos |
| Embeddings | Cloudflare Workers AI | Generate vectors for RAG |
| Vector DB | Cloudflare Vectorize | Semantic search |
| SQL Database | Cloudflare D1 | Structured data storage |
| Object Storage | Cloudflare R2 | Store original images |

---

## Database Schema (D1)

### `reservations` table

```sql
CREATE TABLE reservations (
  id TEXT PRIMARY KEY,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  
  -- Header
  place TEXT,
  reservation_date TEXT,
  reservation_number TEXT,
  seller TEXT,
  
  -- Tour Data
  tour_name TEXT,
  destination TEXT,
  total_days INTEGER,
  accommodation_nights INTEGER,
  departure_datetime TEXT,
  departure_location TEXT,
  return_datetime TEXT,
  return_location TEXT,
  transport_company TEXT,
  onboard_service TEXT,
  seats TEXT,
  
  -- Accommodation
  hotels JSON, -- Array of {name, category, check_in_date}
  substitute_hotels TEXT,
  transfer_type TEXT, -- 'aereo' | 'bus' | 'traffic'
  
  -- Room Type
  room_type TEXT, -- 'single' | 'dbl_in' | 'dbl_ma' | 'tpl_mat' | 'tpl' | 'cpl'
  
  -- Meals
  breakfast INTEGER DEFAULT 0,
  lunch INTEGER DEFAULT 0,
  dinner INTEGER DEFAULT 0,
  
  -- Excursions & Flights
  excursions JSON, -- Array of strings
  flights JSON, -- Array of strings
  
  -- Payment
  cash_amount REAL,
  ticket_value REAL,
  deposit REAL,
  remaining REAL,
  payment_observations TEXT,
  
  -- Totals
  total_tour REAL,
  total_card REAL,
  other_operator_service TEXT,
  final_observations TEXT,
  
  -- Image reference
  image_key TEXT -- R2 object key
);
```

### `passengers` table

```sql
CREATE TABLE passengers (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL,
  passenger_number INTEGER,
  full_name TEXT,
  nationality TEXT,
  birth_date TEXT,
  dni TEXT,
  phone TEXT,
  address TEXT,
  FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
);
```

### `payment_methods` table

```sql
CREATE TABLE payment_methods (
  id TEXT PRIMARY KEY,
  reservation_id TEXT NOT NULL,
  method_type TEXT, -- 'cheque' | 'credit_card'
  
  -- Cheque fields
  cheque_number TEXT,
  bank TEXT,
  due_date TEXT,
  
  -- Credit Card fields
  card_type TEXT, -- 'naranja' | 'provencred' | 'visa' | 'mastercard'
  card_holder TEXT,
  card_number_last4 TEXT, -- Only store last 4 digits for security
  card_expiry TEXT,
  issuing_bank TEXT,
  payment_plan TEXT,
  installments INTEGER,
  coupon_number TEXT,
  
  FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
);
```

---

## API Endpoints

### Core Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/reservations/upload` | Upload photo, extract & store data |
| `GET` | `/api/reservations` | List all reservations |
| `GET` | `/api/reservations/:id` | Get reservation by ID |
| `GET` | `/api/reservations/search` | Semantic search (RAG) |
| `DELETE` | `/api/reservations/:id` | Delete reservation |

### Request/Response Examples

#### POST /api/reservations/upload

**Request:**
```json
{
  "image": "base64_encoded_image_data",
  "mimeType": "image/jpeg"
}
```

**Response:**
```json
{
  "success": true,
  "reservation": {
    "id": "res_abc123",
    "tour_name": "Bariloche Clásico",
    "destination": "Bariloche",
    "passengers": [...],
    ...
  }
}
```

#### GET /api/reservations/search?q=reservas en bariloche

**Response:**
```json
{
  "results": [
    {
      "id": "res_abc123",
      "score": 0.92,
      "tour_name": "Bariloche Clásico",
      "destination": "Bariloche",
      ...
    }
  ]
}
```

---

## File Structure

```
src/
├── index.ts                 # Main Hono app
├── routes/
│   └── reservations.ts      # Reservation endpoints
├── services/
│   ├── anthropic.ts         # Anthropic Vision integration
│   ├── embeddings.ts        # Workers AI embeddings
│   └── storage.ts           # R2 operations
├── db/
│   ├── schema.sql           # D1 schema
│   └── queries.ts           # Database queries
├── types/
│   └── reservation.ts       # TypeScript types
└── utils/
    └── prompts.ts           # LLM prompts for extraction
```

---

## Implementation Tasks

### Phase 1: Setup & Configuration

- [ ] Update `wrangler.jsonc` with D1, R2, Vectorize, and AI bindings
- [ ] Create D1 database and run migrations
- [ ] Create R2 bucket
- [ ] Create Vectorize index
- [ ] Add Anthropic API key as secret

### Phase 2: Core Types & Schema

- [ ] Create TypeScript types for reservation data
- [ ] Create D1 schema SQL file
- [ ] Create database query helpers

### Phase 3: Services

- [ ] Implement Anthropic Vision service (photo → JSON extraction)
- [ ] Implement embeddings service (text → vector)
- [ ] Implement R2 storage service (image upload)

### Phase 4: API Routes

- [ ] `POST /api/reservations/upload` - Full flow
- [ ] `GET /api/reservations` - List all
- [ ] `GET /api/reservations/:id` - Get by ID
- [ ] `GET /api/reservations/search` - Semantic search
- [ ] `DELETE /api/reservations/:id` - Delete

### Phase 5: Testing & Refinement

- [ ] Test with sample reservation photos
- [ ] Refine extraction prompt for accuracy
- [ ] Add error handling and validation
- [ ] Add rate limiting if needed

---

## Environment Variables / Secrets

| Variable | Type | Description |
|----------|------|-------------|
| `ANTHROPIC_API_KEY` | Secret | Anthropic API key for Claude Vision |

---

## Cloudflare Bindings

```jsonc
// wrangler.jsonc additions
{
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "reservations-db",
      "database_id": "<generated>"
    }
  ],
  "r2_buckets": [
    {
      "binding": "IMAGES",
      "bucket_name": "reservation-images"
    }
  ],
  "vectorize": [
    {
      "binding": "VECTOR_INDEX",
      "index_name": "reservations-index"
    }
  ],
  "ai": {
    "binding": "AI"
  }
}
```

---

## Embedding Strategy

For RAG search, we'll create a text representation of each reservation combining key searchable fields:

```typescript
function createEmbeddingText(reservation: Reservation): string {
  return `
    Tour: ${reservation.tour_name}
    Destino: ${reservation.destination}
    Pasajeros: ${reservation.passengers.map(p => p.full_name).join(', ')}
    Hoteles: ${reservation.hotels.map(h => h.name).join(', ')}
    Fecha salida: ${reservation.departure_datetime}
    Vendedor: ${reservation.seller}
  `.trim();
}
```

This allows semantic searches like:
- "reservas a Bariloche"
- "viajes en enero 2024"
- "pasajeros con apellido García"
- "tours con hotel Llao Llao"

---

## Security Considerations

1. **Credit Card Data**: Only store last 4 digits of card numbers
2. **API Authentication**: Consider adding API key auth for production
3. **Input Validation**: Validate image size and type before processing
4. **Rate Limiting**: Limit uploads to prevent abuse
5. **Secrets**: Store Anthropic API key using `wrangler secret put`
