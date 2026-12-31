import { site } from "@/lib/site";

export const metadata = { title: "Support · wya" };

export default function Page() {
  return (
    <main className="info">
      <a href="/">← wya.</a>
      <h1>Support</h1>
      <details open>
        <summary>How do I contact you?</summary>Email the wya team at{" "}
        <a href={`mailto:${site.email}`}>{site.email}</a>. Please don’t send bank
        details or sign-in codes. For a payment or refund, ask the person who
        was paid.
      </details>
      <details open>
        <summary>Do my friends need the app?</summary>They can RSVP in a
        browser. An emailed code gets them in without a password. “Can’t go”
        needs no account.
      </details>
      <details open>
        <summary>What if we haven’t picked a date?</summary>Offer a few options
        for guests to vote on, then choose a time.
      </details>
      <details open>
        <summary>Can I scan the receipt in a browser?</summary>Receipt scanning
        is available in the iPhone app. On the web, type or paste your bill
        instead. The payer checks every line before splitting the bill.
      </details>
      <details open>
        <summary>Does wya take my money?</summary>No. You pay through your bank
        using PayID. The person getting paid checks their bank and confirms it.
        <p>
          Costs are set by the host. wya doesn’t hold or move money, and can’t
          issue refunds or settle disputes. For payments, cancellations and
          refunds, contact your host directly.
        </p>
      </details>
      <details open>
        <summary>How much is the beta?</summary>The iPhone beta is free. Join
        the waitlist for access.
      </details>
      <details open>
        <summary>I’ve paid. Why is it still waiting?</summary>The person you paid
        needs to check their bank and confirm it, so check with them. Transfers
        and refunds happen outside wya.
      </details>
      <details open>
        <summary>How do I get my data or delete my account?</summary>Open You,
        then tap “Download my data” or “Delete account”. <a href="/privacy">Privacy</a>{" "}
        explains what’s removed and what stays.
      </details>
    </main>
  );
}
