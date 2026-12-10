// Shared steps for the web end-to-end tests. The seed accounts' password comes from scripts/test-e2e.sh.
import { expect, type Page } from '@playwright/test';

export const PASSWORD = process.env.WYA_TEST_PASSWORD ?? '';
export const SEED_EVENT = '33333333-3333-3333-3333-333333333333';
export const SEED_ADDRESS = '1 Infinite Loop'; // supabase/seed.sql

// Each test signs up its own people, so runs never depend on what an earlier test left behind
export const uniqueEmail = (who: string) => `e2e-${who}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@wya.test`;

// The stack navigator keeps earlier screens in the page, hidden, so only match what's on screen
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).filter({ visible: true });

export { button, field };

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(password);
  await button(page, 'Sign in').click();
}

/** From an open sign-in page: register with a password (local Auth has email confirmation off, so no code). */
export async function register(page: Page, name: string, email: string, password = 'e2e-password-1') {
  await button(page, 'New here? Create an account').click();
  await field(page, 'Your name').fill(name);
  await field(page, 'Email').fill(email);
  await field(page, 'Password').fill(password);
  await button(page, 'Create account').click();
}

/** A new person opens the seed invite, makes an account and lands on the event (INV-H1 → AUTH-H6 → INV-H2). */
export async function joinSeedEventAsNewGuest(page: Page, name: string) {
  await page.goto('/invite/seedinvite');
  await button(page, 'I already have an account').click();
  await register(page, name, uniqueEmail('guest'));
  // Sign-up, then accept_invite, then the event page loading: three round trips, slower than one assertion's default
  await expect(page).toHaveURL(new RegExp(`/event/${SEED_EVENT}`), { timeout: 20_000 });
}
