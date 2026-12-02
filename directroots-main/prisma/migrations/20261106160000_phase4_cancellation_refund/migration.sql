-- Phase 4: Order Cancellation and Payment Refund Tracking (Path B)
-- Migration: 20261106160000_phase4_cancellation_refund

BEGIN;

-- 1. Add CANCELLED to OrderStatus enum
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- 2. Add refund audit columns to Payment table
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "refundReference" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "refundedAt" TIMESTAMP(3);

COMMIT;
