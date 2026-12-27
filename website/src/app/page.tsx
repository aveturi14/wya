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
  photo: string;
  reply: string;
};

const PARK: Step[] = [
  {
    screen: "vote",
    alt: "Friends voting on Saturday or Sunday, with Sunday ahead",
    title: "Let them pick the day.",
    body: "Send one link. Friends vote on the times, and you lock one in.",
    photo: "beach",
    reply: "by the water",
  },
  {
    screen: "count",
    alt: "Five in, one maybe and one who can’t go",
    title: "See who’s in.",
    body: "Friends answer in their browser with an emailed code. No app, no password.",
    photo: "walk",
    reply: "on our way",
  },
  {
    screen: "talk",
    alt: "The event chat with a poll about what to eat",
    title: "Keep it in one place.",
    body: "Chat and polls sit with the plan. The address stays hidden from people who aren’t coming.",
    photo: "car",
    reply: "chips are sorted",
  },
  {
    screen: "album",
    alt: "A shared album of twelve photos from four people",
    title: "Keep the day.",
    body: "Everyone adds their photos to one album.",
    photo: "picnic",
    reply: "one more photo",
  },
];

const KARAOKE: Step[] = [
  {
    screen: "usual",
    alt: "The host’s karaoke night, with someone asking to join",
    title: "Get the usual people.",
    body: "Invite from past events. Cap the spots and choose who gets in.",
    photo: "dinner",
    reply: "save me a seat",
  },
  {
    screen: "collect",
    alt: "A collection for the karaoke room, $75 of $100 confirmed",
    title: "Get the money before you book.",
    body: "Ask for everyone’s share up front, and see who has paid.",
    photo: "walk",
    reply: "table’s booked",
  },
  {
    screen: "split",
    alt: "A bill where each person ticks what they had",
    title: "Split the bill after.",
    body: "Your iPhone reads the receipt. You check every line, then everyone ticks what they had.",
    photo: "cake",
    reply: "worth it",
  },
  {
    screen: "money",
    alt: "The Money screen showing who owes what",
    title: "Square up.",
    body: "One screen for who owes what. Friends pay by PayID, and you confirm it arrived.",
    photo: "car",
    reply: "see you next time",
  },
];

const FAQ = [
  [
    "Do my friends need the app?",
    "They can RSVP in a browser. An emailed code gets them in without a password. “Can’t go” needs no account.",
  ],
  [
    "What if we haven’t picked a date?",
    "Offer a few options for guests to vote on, then choose a time.",
  ],
  [
    "Can everyone see my address?",
    "Only people who are coming can see the address. Anyone who declines also loses access to the photos.",
  ],
  [
    "Can I scan the receipt in a browser?",
    "The receipt reader is on iPhone. The payer checks every line before splitting the bill.",
  ],
  [
    "Does wya take my money?",
    "No. You pay through your bank using PayID. The person getting paid checks their bank and confirms it.",
  ],
  [
    "How much is the beta?",
    "The iPhone beta is free. Join the waitlist for access.",
  ],
];

const CHAT: [string, string][] = [
  ["", "something this weekend?"],
  ["Sam", "keen!!"],
  ["Priya", "maybe?"],
  ["Gus", "which day though"],
  ["Mia", "not booking it, I’m still owed from last time"],
  ["", "so… who’s actually coming?"],
];

// Both colour versions; CSS shows the one that matches the theme.
function Shot({ screen, alt }: { screen: string; alt: string }) {
  return (
    <>
      {["light", "dark"].map((theme) => (
        <img
          key={theme}
          className={theme}
          src={`/screens/${screen}-${theme}.jpg`}
          alt={alt}
          width={780}
          height={1624}
          loading="lazy"
        />
      ))}
    </>
  );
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
  "The problem",
  "How it works",
  "The photos",
  "Your money",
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
            {REEL.map(([photo, reply], i) => (
              <img
                key={photo}
                className={i ? undefined : "on"}
                src={`/photos/${photo}.jpg`}
                data-reply={reply}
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
          <p className="caption" aria-hidden="true">
            <span>{REEL[0][1]}</span>.
          </p>
          <p className="sub">
            Send one link, see who’s coming and sort the money.
          </p>
        </section>

        <section className="slide chat ink" data-tone="ink" data-reveal>
          <div className="wrap">
            <div className="words">
              <h2>
                <Words text="“Keen!”" />
                <em>
                  <Words text="isn’t an RSVP." from={1} />
                </em>
              </h2>
              <p>
                The group chat is where plans go quiet, and where nobody wants
                to front the money. wya gives yours a list, an answer from each
                person and a way to get paid back.
              </p>
            </div>
            <div className="thread">
              {CHAT.map(([who, text], i) => (
                <p className={who ? undefined : "me"} key={text} style={d(i)}>
                  {who && <small>{who}</small>}
                  {text}
                </p>
              ))}
              <small style={d(8)}>Three days later. Nothing.</small>
            </div>
          </div>
        </section>

        {/* One story or the other: the dock at the bottom picks. */}
        <section className="slide story" id="story" data-tone="paper" data-reveal>
          <Switch className="inline" />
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
                      key={step.screen}
                      data-on={i ? undefined : ""}
                    >
                      <Shot screen={step.screen} alt={step.alt} />
                    </div>
                  ))}
                </Frame>
              </div>
            </div>
          ))}
        </section>

        <section className="slide roll" data-tone="paper" data-reveal>
          <h2 className="wrap">
            <Words text="Then there’s" />
            <em>
              <Words text="the photos." from={2} />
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

        <section className="slide money ink" id="money" data-tone="ink" data-reveal>
          <div className="wrap">
            <h2>
              <Words text="Your money" />
              <em>
                <Words text="stays yours." from={2} />
              </em>
            </h2>
            <ul>
              <li style={d(0)}>
                <b>Bank to bank.</b>Friends pay you by PayID.
              </li>
              <li style={d(1)}>
                <b>Never held.</b>wya doesn’t hold or move money.
              </li>
              <li style={d(2)}>
                <b>Your word counts.</b>Only the person being paid can say it
                arrived.
              </li>
            </ul>
          </div>
        </section>

        <section className="slide faq" id="questions" data-tone="paper" data-reveal>
          <div className="wrap">
            <h2>
              <Words text="Fair questions." />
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
            <small>Free beta · iPhone, and any browser for guests</small>
          </div>
          <footer className="wrap">
            <Wordmark width={64} />
            <nav aria-label="Footer">
              <a href="/privacy">Privacy</a>
              <a href="/support">Support</a>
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
