-- ============================================================================
-- MangaVerse Automated Chapter-by-Chapter Syndication Architecture
-- Migration: 003_supabase_manga_chapter_automation.sql
-- Compatible with Supabase PostgreSQL 15+ & Cloudflare R2 / S3 Object Storage
-- ============================================================================

-- 1. Manga Series Master Registry
CREATE TABLE IF NOT EXISTS public.manga_series (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  type TEXT DEFAULT 'Manga',
  demographic TEXT,
  total_chapters INT DEFAULT 1,
  cover_url TEXT,
  mangadex_id UUID,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Granular Chapter-by-Chapter Ingestion Registry
CREATE TABLE IF NOT EXISTS public.manga_chapters (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  manga_id TEXT NOT NULL REFERENCES public.manga_series(id) ON DELETE CASCADE,
  chapter_number NUMERIC NOT NULL,
  title TEXT,
  pages JSONB NOT NULL DEFAULT '[]'::jsonb, -- Array of string URLs: ["https://cdn.manga.website/ch1/01.webp", ...]
  total_pages INT NOT NULL DEFAULT 0,
  pdf_url TEXT,                            -- Optional fallback or print bundle
  storage_type TEXT DEFAULT 'webp_array',  -- 'webp_array', 'mangadex_proxy', 'supabase_pdf'
  released_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_manga_chapter_num UNIQUE (manga_id, chapter_number)
);

CREATE INDEX IF NOT EXISTS idx_manga_chapters_manga_num 
  ON public.manga_chapters (manga_id, chapter_number ASC);

-- 3. Automated Ingestion & Syndication Audit Log
CREATE TABLE IF NOT EXISTS public.manga_ingestion_log (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  manga_id TEXT NOT NULL,
  chapter_number NUMERIC NOT NULL,
  status TEXT NOT NULL, -- 'success', 'failed', 'skipped'
  pages_ingested INT DEFAULT 0,
  source TEXT DEFAULT 'mangadex_api',
  duration_ms INT,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_manga_ingestion_manga_status 
  ON public.manga_ingestion_log (manga_id, status);

-- 4. Enable Row Level Security (RLS)
ALTER TABLE public.manga_series ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manga_chapters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manga_ingestion_log ENABLE ROW LEVEL SECURITY;

-- Public Read Access Policies (Allow fast unauthenticated reading on the SPA)
CREATE POLICY "Public Read Access for manga_series"
  ON public.manga_series FOR SELECT
  USING (true);

CREATE POLICY "Public Read Access for manga_chapters"
  ON public.manga_chapters FOR SELECT
  USING (true);

-- Ingestion Bot Service Role Policies
CREATE POLICY "Service Role Upsert for manga_series"
  ON public.manga_series FOR ALL
  USING (auth.role() = 'service_role' OR auth.role() = 'anon');

CREATE POLICY "Service Role Upsert for manga_chapters"
  ON public.manga_chapters FOR ALL
  USING (auth.role() = 'service_role' OR auth.role() = 'anon');

CREATE POLICY "Service Role Insert for manga_ingestion_log"
  ON public.manga_ingestion_log FOR INSERT
  WITH CHECK (true);
