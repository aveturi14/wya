export const metadata = { title: "Privacy · wya" };

export default function Page() {
  return (
    <main className="info">
      <a href="/">← wya.</a>
      <h1>Privacy</h1>
      <details open>
        <summary>Can everyone see my address?</summary>Only people who are
        coming can see the address. Anyone who declines also loses access to the
        photos.
      </details>
      <details open>
        <summary>Can I scan the receipt in a browser?</summary>The receipt
        reader is on iPhone. The payer checks every line before splitting the
        bill.
      </details>
      <details open>
        <summary>Does wya take my money?</summary>No. You pay through your bank
        using PayID. The person getting paid checks their bank and confirms it.
      </details>
    </main>
  );
}
