export const metadata = { title: "Support · wya" };

export default function Page() {
  return (
    <main className="info">
      <a href="/">← wya.</a>
      <h1>Support</h1>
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
        <summary>Can I scan the receipt in a browser?</summary>The receipt
        reader is on iPhone. The payer checks every line before splitting the
        bill.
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
    </main>
  );
}
