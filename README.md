# FitCheck.ai

> Your personal AI wardrobe assistant — outfit recommendations from your own closet, matched to your occasion and style.

---

## What it does

Upload your clothes once. Tell FitCheck.ai where you're going. Get AI-generated outfit combinations — top + bottom + shoes — picked from your actual wardrobe, with explanations for why each one works.

**User journey:**

1. **Sign up / Log in** — email + password via Supabase Auth
2. **Add clothes** — upload photos (camera or gallery) or paste an image URL; OpenAI Vision identifies the item automatically
3. **Generate outfits** — pick an occasion, weather, preferred style, and how many outfits you want (1–5)
4. **Review results** — swipe right to save, tap for detail, share
5. **Saved outfits** — revisit your favourite combinations any time

---

## Architecture

```
┌─────────────────────────┐
│   React Native App      │
│   (Expo + TypeScript)   │
└──────────┬──────────────┘
           │  anon key only (safe to expose)
           ▼
┌─────────────────────────┐
│   Supabase              │
│   Auth / DB / Storage   │
└──────────┬──────────────┘
           │  JWT-authenticated
           ▼
┌─────────────────────────┐
│   Edge Functions (Deno) │
│   analyze-clothing      │
│   generate-outfits      │
└──────────┬──────────────┘
           │  server-side secret
           ▼
┌─────────────────────────┐
│   OpenAI API            │
│   gpt-4o (vision)       │
└─────────────────────────┘
```

> The OpenAI API key **never** leaves the server. It lives in Supabase Edge Function secrets only.

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Mobile app | React Native + Expo SDK 51 + TypeScript |
| Navigation | Expo Router (file-based) |
| Authentication | Supabase Auth (email/password) |
| Database | Supabase PostgreSQL with RLS |
| Image storage | Supabase Storage (`wardrobe` bucket) |
| AI — clothing analysis | OpenAI `gpt-4o` vision via Edge Function |
| AI — outfit generation | OpenAI `gpt-4o` via Edge Function |
| Backend | Supabase Edge Functions (Deno) |
| State management | Zustand + TanStack React Query |
| Validation | Zod |
| Haptics | expo-haptics |
| Secure token storage | expo-secure-store |

---

## Project structure

```
fitcheck-ai/
├── mobile/                         # React Native + Expo app
│   ├── app/
│   │   ├── _layout.tsx             # Root layout, auth listener
│   │   ├── (auth)/
│   │   │   ├── login.tsx           # Email/password login
│   │   │   └── signup.tsx          # Create account
│   │   ├── (tabs)/
│   │   │   ├── index.tsx           # Home — AI outfit generator
│   │   │   ├── saved.tsx           # Saved/favourited outfits
│   │   │   ├── collections.tsx     # Digital wardrobe / closet
│   │   │   └── profile.tsx         # Profile + settings
│   │   ├── add-item.tsx            # Add clothing (photo or URL)
│   │   └── outfit/[id].tsx         # Outfit detail + share
│   ├── components/
│   │   ├── OccasionSelector.tsx    # 9-occasion grid with animations
│   │   ├── WeatherCard.tsx         # Weather picker (4 options)
│   │   ├── RecommendationCount.tsx # 1–5 bubble selector
│   │   ├── OutfitCard.tsx          # Swipeable outfit card
│   │   └── ClothingGrid.tsx        # 3-column wardrobe grid
│   ├── lib/
│   │   ├── supabase.ts             # Supabase client + DB types
│   │   └── api.ts                  # Full API layer (CRUD + Edge calls)
│   ├── store/
│   │   ├── authStore.ts            # Zustand — session + profile
│   │   └── wardrobeStore.ts        # Zustand — wardrobe items
│   └── utils/
│       └── theme.ts                # Design tokens, occasions, weather
│
├── supabase/
│   ├── migrations/
│   │   └── 001_initial_schema.sql  # All tables, RLS, storage, indexes
│   ├── functions/
│   │   ├── analyze-clothing/       # OpenAI Vision → clothing metadata
│   │   └── generate-outfits/       # Wardrobe filter → OpenAI → outfits
│   └── config.toml
│
└── .env.example
```

---

## Database schema

| Table | Purpose |
|-------|---------|
| `profiles` | User display name, gender, body type |
| `clothing_items` | All wardrobe items with AI-extracted metadata |
| `outfit_requests` | Log of each generation request |
| `outfits` | Generated outfit records (title + AI explanation) |
| `outfit_items` | Junction table: outfit ↔ clothing items with roles |
| `favorites` | Saved/favourited outfits per user |

All tables use **Row Level Security** — users can only access their own data.

---

## Quick start (mobile)

**Requirements:** Node.js 20+, Expo CLI, a Supabase project

### 1. Set up Supabase

```bash
# Install Supabase CLI
npm install -g supabase

# Log in
supabase login

# Link your project
supabase link --project-ref <your-project-id>

# Run the database migration
supabase db push

# Deploy edge functions
supabase functions deploy analyze-clothing
supabase functions deploy generate-outfits

# Set the OpenAI API key as a secret (NEVER in the app)
supabase secrets set OPENAI_API_KEY=sk-...
```

### 2. Configure the app

```bash
cd mobile
cp .env.example .env
```

Edit `.env`:

```env
EXPO_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

> The anon key is safe to include — it is protected by Row Level Security.  
> **Never add OPENAI_API_KEY here.**

### 3. Start the app

```bash
cd mobile
npm install
npm start
```

Scan the QR code with **Expo Go** on your phone, or press `i` for iOS simulator / `a` for Android emulator.

---

## How the AI works

### Clothing analysis (when you add an item)

```
Photo / URL
     ↓ upload to Supabase Storage
     ↓ public URL
Edge Function: analyze-clothing
     ↓ OpenAI gpt-4o (vision)
     ↓ structured JSON
{
  category, color, pattern,
  style, formality, season, ...
}
     ↓
Save to clothing_items table
```

### Outfit generation

```
User selects: occasion + weather + style + count
     ↓
Edge Function: generate-outfits
     ↓ Stage 1: Hard filter wardrobe by season + formality
     ↓ Stage 2: Build structured prompt with item metadata + images
     ↓ OpenAI gpt-4o
     ↓ Structured JSON: outfit titles + item IDs + reasoning
     ↓ Validate clothing IDs exist in user's wardrobe
     ↓ Save outfits + outfit_items to DB
     ↓
Return full outfits with clothing item details
```

The AI is always told to reference **exact clothing IDs** from the user's wardrobe — it cannot invent items.

---

## Environment variables

| Variable | Where | Description |
|----------|-------|-------------|
| `EXPO_PUBLIC_SUPABASE_URL` | mobile `.env` | Your Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | mobile `.env` | Supabase publishable anon key |
| `OPENAI_API_KEY` | Supabase Edge Function secret | **Never in the app** |

---

## License

MIT
