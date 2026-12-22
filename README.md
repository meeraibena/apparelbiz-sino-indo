# ApparelBiz

A cross-border B2B apparel matchmaking web application connecting Chinese apparel manufacturers with Indonesian wholesale buyers.

## Features

- Multi-language UI switcher supporting **English (`EN`)**, **Mandarin (`中文`)**, and **Bahasa Indonesia (`ID`)** with `localStorage` persistence
- Role-based registration and sign-in (`importer` and `manufacturer`) with profile management
- Search, category filtering, MOQ and unit-price sliders, and side-by-side partner comparison
- Product and buyer spec listing creation and deletion
- Sample dispatch and bulk RFQ submission with status tracking
- Direct trade messaging with a 3-message intro limit prior to mutual follow
- Dual mode support: connects to the Express backend API when running, or falls back to browser `localStorage` offline

## Project Structure

```text
apparelbiz-project/
├── README.md
├── frontend/
│   └── index.html
└── backend/
    ├── server.js
    ├── package.json
    └── .env.example
```

## Prerequisites

- Node.js (v18 or later recommended)
- A modern web browser (Chrome, Edge, Firefox, or Safari)

## Getting Started

### Run with Backend Server

```bash
cd backend
npm install
npm start
```

Then open `http://localhost:3000` in your browser.

### Run Standalone (Offline Mode)

Open `frontend/index.html` directly in your browser. Data is stored locally in `localStorage`.

## Demo Credentials

| Role | Email | Password |
| --- | --- | --- |
| Manufacturer | `factory@lingnan-apparel.cn` | `demo1234` |
| Importer | `buyer@surya-wholesale.id` | `demo1234` |

## API Endpoints

- `GET /api/state` — Fetch current accounts, listings, follows, inquiries, and messages
- `POST /api/auth/register` — Register a new business account
- `POST /api/auth/signin` — Sign in with email and password
- `PUT /api/profile` — Update company, city, and apparel focus
- `POST /api/listings` — Create a custom product or buyer spec listing
- `DELETE /api/listings/:id` — Delete a custom listing
- `POST /api/follows/toggle` — Toggle follow state between partners
- `POST /api/inquiries` — Submit a sample dispatch or bulk RFQ record
- `POST /api/messages` — Send a direct trade message

## Integrated Framework Endpoints (v4)

- `GET /api/framework/catalog` — Fetch modesty profiles, haram material exclusions, recycling tiers, customs lanes, and AQL 2.5 factory rules
- `POST /api/framework/evaluate` — Persist Syar'i, Halal, Eco, and AQL 2.5 evaluation results
- `POST /api/framework/restock-alerts` — Register real-time inventory restock alerts
- `POST /api/framework/escrow` — Create SSL/Escrow & 3PL milestone records

Frontend module: `frontend/framework-engine.js`


## Halal Compliance Screening
Every listing published by any account is screened against Haram/sensitive material rules and labeled/highlighted as **HARAM** when flagged.

- Listings declared or detected as Haram/Non-Halal are explicitly labeled **NON-HALAL / HARAM**, highlighted with a red warning border/banner across cards, modals, and filters.
