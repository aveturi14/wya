import { site } from "@/lib/site";
import { BillDemo, BillProvider, Phone } from "@/components/Demos";
import Motion from "@/components/Motion";

export default function Home() {
  return (
    <BillProvider>
      <a className="skip" href="#top">
        Skip to content
      </a>
      <header>
        <strong className="logo">
          wya<span>.</span>
        </strong>
        <button id="theme" aria-label="Toggle dark mode">
          ◐
        </button>
      </header>
      <a
        className="waitlist"
        href={site.waitlistUrl}
        target="_blank"
        rel="noopener"
      >
        Join the waitlist <span>↗</span>
      </a>
      <main id="top" tabIndex={-1}>
        <div className="opening">
          <section className="hook">
            <div className="copy">
              <small>Free beta · iPhone + web</small>
              <h1>
                <span>Plans that</span> <em>actually</em>{" "}
                <span>
                  happen<span className="pink">.</span>
                </span>
              </h1>
              <p>
                Send one invite link. See who’s coming and split the bill
                without chasing your mates.
              </p>
            </div>
            <Phone />
            <div className="result">
              <small>Dinner party · Wed 30 Dec</small>
              <h2>
                5 going<span className="pink">.</span>
                <br />
                <em>1 maybe.</em>
              </h2>
              <p>
                Friends can RSVP in their browser with an emailed code. No app
                or password needed.
              </p>
            </div>
            <div className="hint" aria-hidden="true">
              ↓ &nbsp; Scroll to RSVP
            </div>
          </section>
          <div className="result-stop" aria-hidden="true" />
        </div>

        <div className="tape" aria-hidden="true">
          <div>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i}>wya? ✳ who’s coming? ✳ save me a seat ✳ </span>
            ))}
          </div>
          <div>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i}>bringing ice? ✳ send the link ✳ on my way ✳ </span>
            ))}
          </div>
        </div>
        <article data-scene="crowd">
          <div>
            <small>The group chat</small>
            <h2>
              Invited 30.
              <br />
              Cooked for 30.
              <br />
              <em>10 came.</em>
            </h2>
            <p>
              That’s a lot of leftover pasta. Ask <b>wya</b> first.
            </p>
          </div>
        </article>
        <article data-scene="make">
          <div>
            <small>The plan · 01 / 04</small>
            <h2>
              Start with
              <br />
              <em>dinner.</em>
            </h2>
            <p>
              Give it a name, a place and a time. Add a photo if you’ve got one.
            </p>
          </div>
        </article>
        <article data-scene="send">
          <div>
            <small>The plan · 02 / 04</small>
            <h2>
              One link.
              <br />
              <em>Everyone.</em>
            </h2>
            <p>
              Drop it in the group chat. Your friends can open it in any
              browser.
            </p>
          </div>
        </article>
        <article data-scene="answer">
          <div>
            <small>The plan · 03 / 04</small>
            <h2>
              Get a real
              <br />
              <em>headcount.</em>
            </h2>
            <p>
              See who’s in, who’s a maybe and who can’t come. No counting thumbs
              up.
            </p>
          </div>
        </article>
        <article data-scene="vote">
          <div>
            <small>The plan · 04 / 04</small>
            <h2>
              Friday or
              <br />
              <em>Saturday?</em>
            </h2>
            <p>
              Let friends vote on a time. Pick the one that works for the group.
            </p>
          </div>
        </article>
        <article data-scene="collect">
          <div>
            <small>Before you book</small>
            <h2>
              Seats for
              <br />
              <em>six?</em>
            </h2>
            <p>
              Ask for everyone’s share before you book. Friends pay you directly
              by PayID.
            </p>
          </div>
        </article>
        <article data-scene="split">
          <div>
            <small>After dinner · Try it</small>
            <h2>
              Who had
              <br />
              <em>the fries?</em>
            </h2>
            <p>
              Your iPhone reads the receipt. Check every line, then choose what
              you had.
            </p>
            <BillDemo />
          </div>
        </article>
        <article data-scene="confirm">
          <div>
            <small>Bank to bank</small>
            <h2>
              Who says
              <br />
              <em>it’s paid?</em>
            </h2>
            <ol>
              <li>You send it in your banking app.</li>
              <li>Only the person getting paid can confirm.</li>
              <li>wya never holds or moves money.</li>
            </ol>
          </div>
        </article>
        <article data-scene="night">
          <div>
            <small>On the night</small>
            <h2>
              “Where
              <br />
              <em>are we?”</em>
            </h2>
            <p>
              The address shows up for people who are coming. Keep directions,
              polls and last-minute ice requests in the event chat.
            </p>
          </div>
        </article>
        <article data-scene="album">
          <div>
            <small>The morning after</small>
            <h2>
              Send the
              <br />
              <em>photos.</em>
            </h2>
            <p>
              Keep the night’s photos together in the event album. No digging
              through messages.
            </p>
          </div>
        </article>
        <aside id="questions">
          <h2>
            Fair <em>questions.</em>
          </h2>
          <details>
            <summary>Do my friends need the app?</summary>They can RSVP in a
            browser. An emailed code gets them in without a password. “Can’t go”
            needs no account.
          </details>
          <details>
            <summary>What if we haven’t picked a date?</summary>Offer a few
            options for guests to vote on, then choose a time.
          </details>
          <details>
            <summary>Can everyone see my address?</summary>Only people who are
            coming can see the address. Anyone who declines also loses access to
            the photos.
          </details>
          <details>
            <summary>Can I scan the receipt in a browser?</summary>The receipt
            reader is on iPhone. The payer checks every line before splitting
            the bill.
          </details>
          <details>
            <summary>Does wya take my money?</summary>No. You pay through your
            bank using PayID. The person getting paid checks their bank and
            confirms it.
          </details>
          <details>
            <summary>How much is the beta?</summary>The iPhone beta is free.
            Join the waitlist for access.
          </details>
        </aside>
        <footer>
          <h2>
            Are you <em>coming?</em>
          </h2>
          <a href={site.waitlistUrl} target="_blank" rel="noopener">
            Join the waitlist ↗
          </a>
          <div className="word">
            wya<span>.</span>
          </div>
          <nav aria-label="Footer">
            <a href="/privacy">Privacy</a>
            <a href="/support">Support</a>
            <a href="#top">Back to top ↑</a>
          </nav>
        </footer>
      </main>
      <div id="dot" aria-hidden="true"></div>
      <div id="cursor" aria-hidden="true"></div>
      <Motion />
    </BillProvider>
  );
}
