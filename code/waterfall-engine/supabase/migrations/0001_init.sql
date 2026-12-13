-- ============================================================================
-- WATERFALL ENRICHMENT ENGINE - DATABASE SCHEMA
-- Migration: 0001_init.sql
-- ============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. COMPANIES TABLE
CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    industry TEXT,
    employee_count INTEGER,
    linkedin_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_companies_domain ON companies(domain);
CREATE INDEX IF NOT EXISTS idx_companies_created_at ON companies(created_at DESC);

-- 2. CONTACTS TABLE
CREATE TABLE IF NOT EXISTS contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
    first_name TEXT,
    last_name TEXT,
    company TEXT,
    company_domain TEXT,
    email TEXT,
    phone TEXT,
    title TEXT,
    linkedin_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contacts_email ON contacts(email);
CREATE INDEX IF NOT EXISTS idx_contacts_linkedin_url ON contacts(linkedin_url);
CREATE INDEX IF NOT EXISTS idx_contacts_company_domain ON contacts(company_domain);
CREATE INDEX IF NOT EXISTS idx_contacts_company_id ON contacts(company_id);
CREATE INDEX IF NOT EXISTS idx_contacts_created_at ON contacts(created_at DESC);

-- 3. CONTACT_ATTRIBUTES TABLE (Flexible Provenance Cache)
CREATE TABLE IF NOT EXISTS contact_attributes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    field TEXT NOT NULL,
    value TEXT NOT NULL,
    source TEXT NOT NULL,
    confidence NUMERIC(4, 3) NOT NULL DEFAULT 1.000,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    -- One current row per (contact, field) — not per (contact, field, source).
    -- source/confidence/verified record *who* produced the current value and
    -- how sure they were, not a separate historical row to keep around.
    CONSTRAINT uq_contact_field UNIQUE(contact_id, field)
);

CREATE INDEX IF NOT EXISTS idx_contact_attributes_contact_id ON contact_attributes(contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_attributes_field_lookup ON contact_attributes(contact_id, field);
CREATE INDEX IF NOT EXISTS idx_contact_attributes_expires_at ON contact_attributes(expires_at);

-- 4. WATERFALL_POLICIES TABLE
CREATE TABLE IF NOT EXISTS waterfall_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    rules JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_waterfall_policies_is_default ON waterfall_policies(is_default);

-- 5. ENRICHMENT_RUNS TABLE
CREATE TABLE IF NOT EXISTS enrichment_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, processing, completed, failed, budget_exceeded
    waterfall_policy_id UUID REFERENCES waterfall_policies(id) ON DELETE SET NULL,
    total_contacts INTEGER NOT NULL DEFAULT 0,
    processed_contacts INTEGER NOT NULL DEFAULT 0,
    successful_contacts INTEGER NOT NULL DEFAULT 0,
    partial_contacts INTEGER NOT NULL DEFAULT 0,
    failed_contacts INTEGER NOT NULL DEFAULT 0,
    cache_hits INTEGER NOT NULL DEFAULT 0,
    provider_calls INTEGER NOT NULL DEFAULT 0,
    api_calls_avoided INTEGER NOT NULL DEFAULT 0,
    total_cost NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
    cost_avoided NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
    max_budget NUMERIC(10, 4),
    max_cost_per_contact NUMERIC(10, 4),
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enrichment_runs_status ON enrichment_runs(status);
CREATE INDEX IF NOT EXISTS idx_enrichment_runs_created_at ON enrichment_runs(created_at DESC);

-- 6. ENRICHMENT_RUN_ITEMS TABLE
CREATE TABLE IF NOT EXISTS enrichment_run_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES enrichment_runs(id) ON DELETE CASCADE,
    contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, success, partial, failed, cached
    fields_requested TEXT[] NOT NULL DEFAULT '{}',
    fields_enriched TEXT[] NOT NULL DEFAULT '{}',
    total_cost NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
    cache_hit BOOLEAN NOT NULL DEFAULT FALSE,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_enrichment_run_items_run_id ON enrichment_run_items(run_id);
CREATE INDEX IF NOT EXISTS idx_enrichment_run_items_contact_id ON enrichment_run_items(contact_id);
CREATE INDEX IF NOT EXISTS idx_enrichment_run_items_status ON enrichment_run_items(status);

-- 7. PROVIDER_REQUESTS TABLE (Audit & Observability Log)
CREATE TABLE IF NOT EXISTS provider_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID REFERENCES enrichment_runs(id) ON DELETE SET NULL,
    contact_id UUID REFERENCES contacts(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    operation TEXT NOT NULL,
    fields_requested TEXT[] NOT NULL DEFAULT '{}',
    fields_returned TEXT[] NOT NULL DEFAULT '{}',
    status TEXT NOT NULL, -- success, no_data, rate_limited, timeout, auth_error, provider_error, invalid_input
    cost NUMERIC(10, 4) NOT NULL DEFAULT 0.0000,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    error_code TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_provider_requests_provider ON provider_requests(provider);
CREATE INDEX IF NOT EXISTS idx_provider_requests_run_id ON provider_requests(run_id);
CREATE INDEX IF NOT EXISTS idx_provider_requests_contact_id ON provider_requests(contact_id);
CREATE INDEX IF NOT EXISTS idx_provider_requests_created_at ON provider_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_provider_requests_status ON provider_requests(status);

-- 8. VERIFICATION_RESULTS TABLE
CREATE TABLE IF NOT EXISTS verification_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    status TEXT NOT NULL, -- deliverable, risky, undeliverable, unknown
    provider TEXT NOT NULL,
    confidence NUMERIC(4, 3) NOT NULL DEFAULT 1.000,
    verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_verification_results_contact_id ON verification_results(contact_id);
CREATE INDEX IF NOT EXISTS idx_verification_results_email ON verification_results(email);
CREATE INDEX IF NOT EXISTS idx_verification_results_verified_at ON verification_results(verified_at DESC);
