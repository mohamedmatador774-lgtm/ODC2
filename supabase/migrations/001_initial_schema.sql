-- ============================================================================
-- Masna3ak — Production PostgreSQL / Supabase Database Schema & RLS Policies
-- All 15 core relational tables for Egypt's AI Manufacturing Marketplace
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES (extends auth.users in Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'manufacturer', 'admin')),
  phone TEXT,
  company_name TEXT,
  governorate TEXT,
  city TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'ar')),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. MANUFACTURERS
CREATE TABLE IF NOT EXISTS public.manufacturers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  business_name TEXT NOT NULL,
  business_name_ar TEXT NOT NULL,
  badge_title TEXT DEFAULT 'Verified Workshop',
  badge_title_ar TEXT DEFAULT 'ورشة معتمدة',
  about TEXT NOT NULL,
  about_ar TEXT NOT NULL,
  governorate TEXT NOT NULL,
  governorate_ar TEXT NOT NULL,
  city TEXT NOT NULL,
  city_ar TEXT NOT NULL,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  min_order_qty INTEGER NOT NULL DEFAULT 1,
  indicative_starting_price_egp NUMERIC(12, 2) NOT NULL DEFAULT 100.00,
  lead_time_days INTEGER NOT NULL DEFAULT 3,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 4.80,
  review_count INTEGER NOT NULL DEFAULT 0,
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  contact_phone TEXT,
  contact_whatsapp TEXT,
  contact_email TEXT,
  banner_image_url TEXT,
  logo_emoji TEXT DEFAULT '🏭',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. MANUFACTURER SERVICES
CREATE TABLE IF NOT EXISTS public.manufacturer_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturers(id) ON DELETE CASCADE,
  category_slug TEXT NOT NULL,
  supported_formats TEXT[] NOT NULL DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 4. MANUFACTURER MACHINES
CREATE TABLE IF NOT EXISTS public.manufacturer_machines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturers(id) ON DELETE CASCADE,
  machine_name TEXT NOT NULL,
  specs TEXT NOT NULL,
  max_envelope_mm TEXT,
  tolerance_mm NUMERIC(6, 4)
);

-- 5. MANUFACTURER MATERIALS
CREATE TABLE IF NOT EXISTS public.manufacturer_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturers(id) ON DELETE CASCADE,
  category_slug TEXT NOT NULL,
  material_name TEXT NOT NULL,
  unit_rate_egp NUMERIC(10, 2)
);

-- 6. PROJECTS
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  preferred_material TEXT,
  color TEXT,
  instructions TEXT,
  category_specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'uploaded', 'analyzed', 'quoted', 'ordered')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. UPLOADED FILES (private storage references)
CREATE TABLE IF NOT EXISTS public.uploaded_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  uploader_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  original_filename TEXT NOT NULL,
  sanitized_filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  detected_format TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  sha256_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. AI ANALYSIS
CREATE TABLE IF NOT EXISTS public.ai_analysis (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  engine_mode TEXT NOT NULL DEFAULT 'deterministic',
  manufacturability_score INTEGER NOT NULL CHECK (manufacturability_score BETWEEN 0 AND 100),
  geometry_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  issues JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommended_method TEXT NOT NULL,
  recommended_method_ar TEXT,
  alternative_method TEXT,
  alternative_method_ar TEXT,
  recommendation_explanation TEXT,
  recommendation_explanation_ar TEXT,
  limitations_disclaimer TEXT NOT NULL,
  limitations_disclaimer_ar TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. COST ESTIMATES
CREATE TABLE IF NOT EXISTS public.cost_estimates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  currency TEXT NOT NULL DEFAULT 'EGP',
  material_cost_egp NUMERIC(12, 2) NOT NULL,
  machine_time_cost_egp NUMERIC(12, 2) NOT NULL,
  setup_cost_egp NUMERIC(12, 2) NOT NULL,
  finishing_cost_egp NUMERIC(12, 2) NOT NULL,
  volume_discount_egp NUMERIC(12, 2) NOT NULL DEFAULT 0,
  unit_price_egp NUMERIC(12, 2) NOT NULL,
  total_price_egp NUMERIC(12, 2) NOT NULL,
  estimated_lead_days INTEGER NOT NULL,
  assumptions JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_estimate BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. QUOTATIONS
CREATE TABLE IF NOT EXISTS public.quotations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_code TEXT UNIQUE NOT NULL,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturers(id) ON DELETE CASCADE,
  requested_quantity INTEGER NOT NULL,
  customer_notes TEXT,
  unit_price_egp NUMERIC(12, 2),
  total_price_egp NUMERIC(12, 2),
  duration_days INTEGER,
  material TEXT,
  finishing TEXT,
  additional_fees_egp NUMERIC(12, 2) DEFAULT 0,
  valid_until DATE,
  manufacturer_notes TEXT,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'submitted', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. ORDERS
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT UNIQUE NOT NULL,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE RESTRICT,
  quotation_id UUID REFERENCES public.quotations(id) ON DELETE RESTRICT,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturers(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL,
  final_price_egp NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_confirmation' CHECK (status IN (
    'pending_confirmation', 'awaiting_payment', 'confirmed', 'in_production',
    'quality_check', 'ready_for_delivery', 'shipped', 'delivered', 'cancelled'
  )),
  shipping_partner TEXT,
  tracking_code TEXT,
  delivery_address TEXT,
  estimated_delivery_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. PAYMENTS (Simulated gateway references — never store raw card details)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('paymob', 'fawry', 'instapay', 'cod')),
  amount_egp NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'refunded')),
  reference_code TEXT,
  is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. REVIEWS
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  manufacturer_id UUID NOT NULL REFERENCES public.manufacturers(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL DEFAULT 'info',
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. PRICING RULES
CREATE TABLE IF NOT EXISTS public.pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_slug TEXT UNIQUE NOT NULL,
  base_setup_fee_egp NUMERIC(10, 2) NOT NULL,
  machine_hour_rate_egp NUMERIC(10, 2) NOT NULL,
  material_multiplier NUMERIC(6, 3) NOT NULL DEFAULT 1.000,
  finishing_fee_egp NUMERIC(10, 2) NOT NULL DEFAULT 50.00,
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_projects_customer ON public.projects(customer_id);
CREATE INDEX IF NOT EXISTS idx_quotations_project ON public.quotations(project_id);
CREATE INDEX IF NOT EXISTS idx_quotations_mfg ON public.quotations(manufacturer_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_mfg ON public.orders(manufacturer_id);

-- Row Level Security (Supabase RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.uploaded_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Customers read own projects" ON public.projects
  FOR SELECT USING (auth.uid() = customer_id);

CREATE POLICY "Customers insert own projects" ON public.projects
  FOR INSERT WITH CHECK (auth.uid() = customer_id);

CREATE POLICY "Manufacturers read assigned quotations" ON public.quotations
  FOR SELECT USING (
    auth.uid() = customer_id OR
    EXISTS (SELECT 1 FROM public.manufacturers m WHERE m.id = manufacturer_id AND m.owner_profile_id = auth.uid())
  );
