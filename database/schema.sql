-- SERVICESPLUS ELECTRIC — schéma PostgreSQL
-- Règle absolue : tous les montants sont en Pi (NUMERIC(20,7), jamais de float)
-- et la devise est enregistrée explicitement comme 'PI' (contrainte CHECK).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SEQUENCE IF NOT EXISTS quote_seq START 1;
CREATE SEQUENCE IF NOT EXISTS invoice_seq START 1;

-- 1. users (clients connectés via Pi Network)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pi_uid TEXT NOT NULL UNIQUE,
  pi_username TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Rôle : 'customer' par défaut. Seul un administrateur de la base peut le passer à 'admin' (voir docs/DEPLOIEMENT.md).
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin'));

-- 2. customer_profiles
CREATE TABLE IF NOT EXISTS customer_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  city TEXT,
  district TEXT,
  address TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. technicians
CREATE TABLE IF NOT EXISTS technicians (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  specialties TEXT[] NOT NULL DEFAULT '{}',
  available BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. service_categories
CREATE TABLE IF NOT EXISTS service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  sort_order INT NOT NULL DEFAULT 0
);

-- 6. services
CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES service_categories(id),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  indicative_price_pi NUMERIC(20,7) CHECK (indicative_price_pi IS NULL OR indicative_price_pi >= 0),
  currency CHAR(2) NOT NULL DEFAULT 'PI' CHECK (currency = 'PI'),
  popular BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. service_requests
CREATE TABLE IF NOT EXISTS service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES users(id),
  service_id UUID REFERENCES services(id),
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  description TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT NOT NULL,
  address TEXT NOT NULL,
  desired_date DATE,
  desired_time TIME,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN
    ('new','study','quote_sent','quote_accepted','scheduled','in_progress','done','cancelled')),
  technician_id UUID REFERENCES technicians(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_requests_user ON service_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON service_requests(status);

-- Frais de demande de devis : une demande est « awaiting_payment » tant que les frais ne sont pas payés.
ALTER TABLE service_requests DROP CONSTRAINT IF EXISTS service_requests_status_check;
ALTER TABLE service_requests ADD CONSTRAINT service_requests_status_check CHECK (status IN
  ('awaiting_payment','new','study','quote_sent','quote_accepted','scheduled','in_progress','done','cancelled'));

-- 8. request_images
CREATE TABLE IF NOT EXISTS request_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 9. quotes (devis, exclusivement en Pi)
CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE,
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  issued_at DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE NOT NULL,
  description TEXT NOT NULL,
  materials_pi NUMERIC(20,7) NOT NULL CHECK (materials_pi >= 0),
  labor_pi NUMERIC(20,7) NOT NULL CHECK (labor_pi >= 0),
  extra_fees_pi NUMERIC(20,7) NOT NULL DEFAULT 0 CHECK (extra_fees_pi >= 0),
  total_pi NUMERIC(20,7) NOT NULL CHECK (total_pi > 0),
  deposit_pi NUMERIC(20,7) NOT NULL DEFAULT 0 CHECK (deposit_pi >= 0),
  balance_pi NUMERIC(20,7) NOT NULL CHECK (balance_pi >= 0),
  currency CHAR(2) NOT NULL DEFAULT 'PI' CHECK (currency = 'PI'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','refused','expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (deposit_pi <= total_pi),
  CHECK (total_pi = materials_pi + labor_pi + extra_fees_pi),
  CHECK (balance_pi = total_pi - deposit_pi)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_quote_request ON quotes(request_id);

-- 10. quote_items
CREATE TABLE IF NOT EXISTS quote_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  quantity INT NOT NULL CHECK (quantity > 0),
  unit_price_pi NUMERIC(20,7) NOT NULL CHECK (unit_price_pi >= 0),
  total_pi NUMERIC(20,7) NOT NULL CHECK (total_pi >= 0),
  currency CHAR(2) NOT NULL DEFAULT 'PI' CHECK (currency = 'PI')
);

-- Unité de chaque équipement (unité, m, lot, kg…).
ALTER TABLE quote_items ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'unité';

-- 11. interventions
CREATE TABLE IF NOT EXISTS interventions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES service_requests(id) ON DELETE CASCADE,
  technician_id UUID REFERENCES technicians(id),
  scheduled_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  notes TEXT
);

-- 12. intervention_history
CREATE TABLE IF NOT EXISTS intervention_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. payments
CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id),
  quote_id UUID NOT NULL REFERENCES quotes(id),
  user_id UUID NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('deposit','balance','full')),
  amount_pi NUMERIC(20,7) NOT NULL CHECK (amount_pi > 0),
  currency CHAR(2) NOT NULL DEFAULT 'PI' CHECK (currency = 'PI'),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','completed','failed','cancelled')),
  pi_payment_id TEXT UNIQUE,
  txid TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_payments_quote ON payments(quote_id);
-- Paiement des frais de demande de devis (pas de devis associé).
ALTER TABLE payments ALTER COLUMN quote_id DROP NOT NULL;
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_kind_check;
ALTER TABLE payments ADD CONSTRAINT payments_kind_check CHECK (kind IN ('deposit','balance','full','request_fee'));
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_quote_required;
ALTER TABLE payments ADD CONSTRAINT payments_quote_required CHECK (kind = 'request_fee' OR quote_id IS NOT NULL);
-- Un seul paiement de frais confirmé par demande.
CREATE UNIQUE INDEX IF NOT EXISTS uq_payments_request_fee_done ON payments(request_id) WHERE kind='request_fee' AND status='completed';

-- 14. pi_transactions (journal des échanges avec l'API Pi)
CREATE TABLE IF NOT EXISTS pi_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id UUID NOT NULL REFERENCES payments(id),
  pi_payment_id TEXT NOT NULL,
  txid TEXT,
  event TEXT NOT NULL,
  raw JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 15. invoices
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE,
  quote_id UUID NOT NULL UNIQUE REFERENCES quotes(id),
  request_id UUID NOT NULL REFERENCES service_requests(id),
  user_id UUID NOT NULL REFERENCES users(id),
  total_pi NUMERIC(20,7) NOT NULL,
  paid_pi NUMERIC(20,7) NOT NULL DEFAULT 0,
  balance_pi NUMERIC(20,7) NOT NULL,
  currency CHAR(2) NOT NULL DEFAULT 'PI' CHECK (currency = 'PI'),
  status TEXT NOT NULL DEFAULT 'partial' CHECK (status IN ('partial','paid')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. reviews
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES service_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 17. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read);

-- 18. company_settings
CREATE TABLE IF NOT EXISTS company_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- 19. promotions
CREATE TABLE IF NOT EXISTS promotions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  active BOOLEAN NOT NULL DEFAULT true,
  starts_at DATE,
  ends_at DATE
);

-- 20. testnet_payouts : test de réception A2U (Testnet), un seul envoi par client
CREATE TABLE IF NOT EXISTS testnet_payouts (
  customer_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  amount NUMERIC(20,7) NOT NULL,
  payment_id TEXT,
  txid TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sécurité : RLS activée sur toutes les tables, sans aucune policy.
-- L'API publique Supabase (clé anon) ne peut donc rien lire ni écrire ;
-- seul le backend (connexion Postgres directe) accède aux données.
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;
