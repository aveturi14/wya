// auth-email (#541): Supabase Auth's Send Email hook. The logic is in handler.ts.
import nodemailer from 'npm:nodemailer@10.6.11';
import { handler } from './handler.ts';

declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void };

Deno.serve((req) => handler(req, (options) => nodemailer.createTransport(options), (work) => EdgeRuntime.waitUntil(work)));
