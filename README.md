# Restaurant OS

QR/NFC restaurant ordering and operations dashboard built with Next.js and Supabase.

## Features
- Public mobile menu with table selection and cart
- Live order workflow: received → accepted → preparing → ready → served
- Menu availability controls
- Sales and item analytics
- Cash, UPI and online payment status tracking (online gateway requires provider credentials)

## Setup
1. Copy `.env.example` to `.env.local` and add the Supabase URL and publishable key.
2. Run `npm install` and `npm run dev`.
3. Create an owner account at `/login`, then finish restaurant setup.

Database migration: `supabase/migrations/20270102000000_initial_schema.sql`.
