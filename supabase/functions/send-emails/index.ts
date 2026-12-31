// send-emails (#100): sends the queued emails through Gmail. The logic is in handler.ts.
import nodemailer from 'npm:nodemailer@10.6.11';
import { handler } from './handler.ts';

Deno.serve((req) => handler(req, (options) => nodemailer.createTransport(options)));
