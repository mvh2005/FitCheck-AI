-- ============================================================
-- FitCheck.ai — Minimal Prototype Schema
-- Apply this in: Supabase Dashboard → SQL Editor → Run
-- ============================================================


-- ── 1. clothes table ──────────────────────────────────────────────────────────
-- Stores every clothing item a user uploads.
-- "type" = top | bottom | shoes | dress | outerwear | accessory
-- "season" = array so one item can apply to multiple seasons

CREATE TABLE IF NOT EXISTS clothes (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  image_url  TEXT        NOT NULL,
  type       TEXT,                         -- filled by Edge Function AI
  color      TEXT,                         -- filled by Edge Function AI
  style      TEXT,                         -- filled by Edge Function AI
  season     TEXT[],                       -- filled by Edge Function AI
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for fast per-user queries
CREATE INDEX IF NOT EXISTS idx_clothes_user_id ON clothes(user_id);


-- ── 2. Row-Level Security ─────────────────────────────────────────────────────
-- Users can only read/write/delete their own rows.

ALTER TABLE clothes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users see own clothes"
  ON clothes FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "users insert own clothes"
  ON clothes FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "users delete own clothes"
  ON clothes FOR DELETE
  USING (auth.uid() = user_id);


-- ── 3. Storage bucket ─────────────────────────────────────────────────────────
-- Public bucket: images are served via a public URL (no signed URLs needed).
-- Files are stored under <user_id>/<timestamp>.<ext>
-- RLS ensures each user can only upload/delete their own folder.

INSERT INTO storage.buckets (id, name, public)
VALUES ('clothing-images', 'clothing-images', true)
ON CONFLICT (id) DO NOTHING;

-- Allow any authenticated user to upload to their own folder
CREATE POLICY "auth users upload own images"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'clothing-images'
    AND auth.role() = 'authenticated'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- Anyone can view images (bucket is public, so this is mainly for the API)
CREATE POLICY "public can view clothing images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'clothing-images');

-- Users can delete only their own images
CREATE POLICY "auth users delete own images"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'clothing-images'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );
