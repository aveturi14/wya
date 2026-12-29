import Story from "@/components/Story";
import Words from "@/components/Reveal";
import Wordmark from "@/components/Wordmark";
import { site } from "@/lib/site";

// The photos are the brand kit's AI concept images: replace them with approved
// originals before publishing.

// Two made-up plans, one free and one with money, cover the beta (#447).
// The screens are captures of the app running on made-up local data.
type Step = {
  screen: string;
  alt: string;
  title: string;
  body: string;
};

const PARK: Step[] = [
  {
    screen: "vote",
    alt: "Friends voting on Saturday or Sunday, with Sunday ahead",
    title: "Saturday or Sunday?",
    body: "Suggest a few times and let everyone vote.",
  },
  {
    screen: "count",
    alt: "Five in, one maybe and one who can’t go",
    title: "Five of us so far.",
    body: "See who’s coming, who’s still deciding and who can’t make it.",
  },
  {
    screen: "talk",
    alt: "The event chat with a poll about what to eat",
    title: "Who’s bringing ice?",
    body: "Run a poll or ask in the event chat.",
  },
  {
    screen: "album",
    alt: "A shared album of twelve photos from four people",
    title: "Anyone get a group shot?",
    body: "Everyone can add their photos to the same album.",
  },
];

const KARAOKE: Step[] = [
  {
    screen: "usual",
    alt: "The host’s karaoke night, with someone asking to join",
    title: "Same crew as last time?",
    body: "Invite friends from a previous night out.",
  },
  {
    screen: "collect",
    alt: "A collection for the karaoke room, $75 of $100 confirmed",
    title: "The room’s $100.",
    body: "Ask everyone for their share before you book. See how much has come in.",
  },
  {
    screen: "split",
    alt: "A bill where each person ticks what they had",
    title: "Who ordered the chips?",
    body: "Scan the receipt on your iPhone, check it over and let everyone pick what they had.",
  },
  {
    screen: "money",
    alt: "The Money screen showing who owes what",
    title: "Who owes what?",
    body: "Friends pay you by PayID. Check your bank account, then mark the payment as received in wya.",
  },
];

const FAQ: [string, React.ReactNode][] = [
  ["Do my friends need to download wya?", "No. They can open your invite link, RSVP and take part from their browser."],
  ["What if we haven’t picked a date?", "Suggest a few options and see what works for everyone before settling on a date."],
  ["Who can see my address?", "You and the guests you’ve invited. If someone declines, they lose access to the address and event photos."],
  [
    "What happens to my details?",
    <>
      The app has no ads or analytics. You can download your data or delete your account from the You tab.{" "}
      <a href="/privacy">Privacy</a> lists what’s kept and who can see it.
    </>,
  ],
  [
    "Does wya handle the money?",
    "No. Friends pay you directly by PayID, and wya never holds or moves it. The host sets the costs and sorts out any refunds.",
  ],
  ["Is wya free?", "Yes, the iPhone beta is free. Join the waitlist and we’ll let you know when you can get started."],
];

const CHAT: [string, string][] = [
  ["", "dinner on friday?"],
  ["Sam", "keen!!"],
  ["Priya", "what time?"],
  ["Gus", "might bring someone"],
  ["Mia", "wait are we still doing saturday?"],
  ["", "guys i need to book the table 😭"],
];

// Both colour versions; CSS shows the one that matches the theme.
function Capture({ name, alt = "", className = "" }: { name: string; alt?: string; className?: string }) {
  return ["light", "dark"].map((theme) => (
    <img
      key={theme}
      className={`${theme} ${className}`}
      src={`/screens/${name}-${theme}.jpg`}
      alt={alt}
      width={804}
      height={1624}
      loading="lazy"
    />
  ));
}

function Shot({ screen, alt }: { screen: string; alt: string }) {
  return (
    <>
      <Capture name={screen} alt={alt} />
      {screen === "talk" && <Composer />}
      <DemoAction screen={screen} />
    </>
  );
}

// The chat's message bar, drawn here so it sits clear of the home indicator.
function Composer() {
  return (
    <div className="composer" aria-hidden="true">
      <div className="field">
        <span className="hint">Message</span>
        <span className="draft">where exactly do we meet?</span>
        <svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></svg>
      </div>
      <i className="send">
        <svg viewBox="0 0 24 24"><path d="M12 19V5M6 11l6-6 6 6" /></svg>
      </i>
    </div>
  );
}

// Only what changes. The other states are made by scripts/prepare-screens.py.
function DemoAction({ screen }: { screen: string }) {
  switch (screen) {
    case "talk":
      return <div className="action replies" aria-hidden="true">
        <span /><span /><span /><span />
      </div>;
    case "album":
      return <div className="action viewer" aria-hidden="true">
        <div>×　 6 of 12</div>
        <img src="/photos/dinner.jpg" alt="" />
      </div>;
    case "collect":
      return <div className="action" aria-hidden="true">
        <Capture name="collect-before" className="before" />
        <div className="meter" />
        <Confirmation name="Sam" />
      </div>;
    case "split":
      return <div className="action" aria-hidden="true">
        <Capture name="split-before" className="before" />
        <Capture name="split-done" className="done" />
      </div>;
    case "money":
      return <div className="action" aria-hidden="true">
        <Capture name="money-after" className="after" />
        <Confirmation name="Gus" />
      </div>;
    default: return null;
  }
}

function Confirmation({ name }: { name: string }) {
  return <div className="confirmation">
    <div>
      <b>{name} says they paid $25.00</b>
      Check your bank account before confirming.
      <strong>Mark as received</strong>
    </div>
  </div>;
}

// iPhone 18 Pro: 402 × 874 pt screen with a Dynamic Island.
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="frame">
      <div className="screen">
        <div className="status" aria-hidden="true">
          <span>9:41</span>
          <i className="island" />
          <span className="battery" />
        </div>
        <div className="app">{children}</div>
        <i className="homebar" aria-hidden="true" />
      </div>
    </div>
  );
}

const PLANS = [
  { id: "park", name: "Sunday at the park", steps: PARK },
  { id: "karaoke", name: "Karaoke night", steps: KARAOKE },
];

const REEL = [
  ["dinner", "save me a seat"],
  ["beach", "by the water"],
  ["cake", "you came"],
  ["walk", "on our way"],
  ["car", "chips are sorted"],
  ["picnic", "bring ice"],
];

// The story picker: in the dock on laptops, above the story on phones.
const Switch = ({ className = "" }) => (
  <div className={`seg ${className}`} role="group" aria-label="Pick a story">
    {PLANS.map((plan, i) => (
      <button
        key={plan.id}
        type="button"
        data-go={plan.id}
        aria-pressed={i === 0}
      >
        {plan.name}
      </button>
    ))}
    <i aria-hidden="true" />
  </div>
);

// What each "next" button on a phone leads to, in page order.
const NEXT = [
  "The group chat",
  "How it works",
  "The photos",
  "Questions",
  "Join us",
];

const d = (n: number) => ({ "--d": n }) as React.CSSProperties;

const waitlist = (className: string, label = "Join the waitlist") => (
  <a
    className={className}
    href={site.waitlistUrl}
    target="_blank"
    rel="noopener"
    aria-label="Join the waitlist"
  >
    {label}
  </a>
);

export default function Home() {
  return (
    <>
      <a className="skip" href="#top">
        Skip to content
      </a>

      {/* The opening: one roll of film, the logo, then in. Once per visit. */}
      <div className="intro" aria-hidden="true">
        <div className="strip">
          <div>
            {[...REEL, ...REEL, ...REEL].map(([photo], i) => (
              <img key={i} src={`/photos/${photo}.jpg`} alt="" />
            ))}
          </div>
        </div>
        <span className="mark">
          <Wordmark width={440} />
        </span>
        <small>click to skip</small>
      </div>

      <header className="top" data-tone="photo">
        <button
          id="theme"
          className="logo"
          type="button"
          aria-label="Toggle dark mode"
        >
          <Wordmark width={76} />
          <i aria-hidden="true" />
        </button>
        <nav aria-label="Main">
          <button id="still" type="button">
            Pause
          </button>
          <a href="#questions">Questions</a>
          {waitlist("join", "Join")}
        </nav>
      </header>

      <main id="top" tabIndex={-1}>
        <section className="slide hero" data-tone="photo" data-reveal>
          <div className="reel" aria-hidden="true">
            {REEL.map(([photo], i) => (
              <img
                key={photo}
                className={i ? undefined : "on"}
                src={`/photos/${photo}.jpg`}
                alt=""
              />
            ))}
          </div>
          <h1>
            <span className="line1">
              <Words text="Plans that" />
            </span>
            <em>
              <Words text="actually" from={2} />
              <span className="w">
                <span style={d(3)}>
                  happen
                  <i className="sq settle" />
                </span>
              </span>
            </em>
          </h1>
          <p className="sub">
            Invite your friends, find a day that works and see who’s coming. They don’t even need the app.
          </p>
        </section>

        <section className="slide chat ink" data-tone="ink" data-reveal>
          <div className="wrap">
            <div className="words">
              <h2>
                <Words text="How many" />
                <em>
                  <Words text="am I booking for?" from={2} />
                </em>
              </h2>
              <p>
                Send a wya link to the group chat. Everyone can pick a day and let you know if they’re coming.
              </p>
            </div>
            <div className="thread">
              {CHAT.map(([who, text], i) => (
                <p className={who ? undefined : "me"} key={text} style={d(i)}>
                  {who && <small>{who}</small>}
                  {text}
                </p>
              ))}
            </div>
          </div>
        </section>

        {/* One story or the other: the dock at the bottom picks. */}
        <section className="slide story" id="story" data-tone="paper" data-reveal>
          <Switch className="inline" />
          <button type="button" className="playback">Pause demo</button>
          {PLANS.map((plan, n) => (
            <div
              className="panel wrap"
              id={plan.id}
              key={plan.id}
              data-off={n ? "" : undefined}
            >
              <div>
                <h2>{plan.name}</h2>
                <ol className="steps">
                  {plan.steps.map((step, i) => (
                    <li key={step.screen} className={i ? undefined : "on"}>
                      <button type="button" aria-current={i ? undefined : "step"}>
                        {step.title}
                      </button>
                      <p>{step.body}</p>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="phone">
                <Frame>
                  {plan.steps.map((step, i) => (
                    <div
                      className="shot"
                      data-screen={step.screen}
                      aria-hidden={i !== 0}
                      key={step.screen}
                      data-on={i ? undefined : ""}
                    >
                      <Shot screen={step.screen} alt={step.alt} />
                    </div>
                  ))}
                </Frame>
                <button className="advance" type="button" aria-label="Show next demo step" />
              </div>
            </div>
          ))}
        </section>

        <section className="slide roll" data-tone="paper" data-reveal>
          <h2 className="wrap">
            <em>
              <Words text="send me that one." />
            </em>
          </h2>
          {[REEL, [...REEL].reverse()].map((row, r) => (
            <div className="marquee" key={r} aria-hidden="true">
              <div>
                {[...row, ...row, ...row, ...row].map(([photo, reply], i) => (
                  <figure key={i}>
                    <img
                      src={`/photos/${photo}.jpg`}
                      alt=""
                      loading="lazy"
                      data-view
                      data-reply={reply + "."}
                    />
                  </figure>
                ))}
              </div>
            </div>
          ))}
        </section>

        <section className="slide faq" id="questions" data-tone="paper" data-reveal>
          <div className="wrap">
            <h2>
              <Words text="Questions" />
            </h2>
            <div>
              {FAQ.map(([question, answer], i) => (
                <details key={question} name="faq" style={d(i)}>
                  <summary>{question}</summary>
                  <p>{answer}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="slide close" data-tone="photo" data-reveal>
          <img src="/photos/cake.jpg" alt="" loading="lazy" />
          <div className="wrap">
            <h2>
              <Words text="Getting together," />
              <em>
                <Words text="made" from={2} />
                <span className="w">
                  <span style={d(3)}>
                    simple
                    <i className="sq settle" />
                  </span>
                </span>
              </em>
            </h2>
            {waitlist("btn magnet")}
            <small>Free beta for iPhone. Guests can join from their browser.</small>
          </div>
          <footer className="wrap">
            <Wordmark width={64} />
            <nav aria-label="Footer">
              <a href="/privacy">Privacy</a>
              <a href="/support">Support</a>
              <a href={`mailto:${site.email}`}>Contact</a>
              <a href="#top">Back to top</a>
            </nav>
          </footer>
        </section>
      </main>

      <div className="dock">
        <Switch />
        {waitlist("join magnet", "Join")}
      </div>

      {/* phones: a way to the next section */}
      <button className="next" type="button" data-names={NEXT.join("|")}>
        {NEXT[0]} ↓
      </button>

      <div className="glass" aria-hidden="true">
        <div className="blob" />
        <div className="dot" />
        <div className="say" />
      </div>
      <Story />
    </>
  );
}
