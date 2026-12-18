-- CeylonGo Phase 2 Extension (Part 1): Add 'pending_assignment' booking status.
-- Kept in its own migration file so PostgreSQL commits the new enum value
-- before subsequent migrations reference it in triggers and functions.
-- Safe and idempotent.

alter type public.booking_status add value if not exists 'pending_assignment';
