-- ROLE-D10 (#475): exact coordinates say where an event is, so nobody selects them
-- directly, the same as `address` (20261012000200_address_gating.sql). Nothing writes
-- or reads them yet; when something does, hand them out beside get_event_addresses().
-- Web builds that still ask for these columns fail with 42501: deploy the app first.
revoke select (latitude, longitude) on public.events from anon, authenticated;
