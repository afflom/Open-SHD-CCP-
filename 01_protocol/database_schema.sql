-- Initial Schema for SHD-CCP Service Website

-- 1. Structured Data: Users and Subscriptions (OLTP)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    subscription_tier TEXT DEFAULT 'free',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. Hybrid Data: Transactions and Analytical Metadata (HTAP)
CREATE TABLE compression_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    filename TEXT NOT NULL,
    original_size_bytes BIGINT NOT NULL,
    compressed_size_bytes BIGINT NOT NULL,
    compression_ratio NUMERIC GENERATED ALWAYS AS (
        CAST(original_size_bytes AS NUMERIC) / NULLIF(compressed_size_bytes, 0)
    ) STORED,
    
    -- Flexible JSONB for SHD-CCP specific block classification and manifest
    manifest_data JSONB NOT NULL,
    
    status TEXT DEFAULT 'completed',
    processed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for HTAP Performance
CREATE INDEX idx_compression_jobs_user_id ON compression_jobs(user_id);
CREATE INDEX idx_compression_jobs_processed_at ON compression_jobs(processed_at);

-- GIN Index for deep searching within SHD-CCP manifests
CREATE INDEX idx_compression_jobs_manifest ON compression_jobs USING GIN (manifest_data);