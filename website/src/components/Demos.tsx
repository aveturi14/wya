"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { gsap, MOTION_OK } from "@/lib/gsap";

function celebrate(button: HTMLElement) {
  if (!matchMedia(MOTION_OK).matches) return;
  const { left, top, width } = button.getBoundingClientRect();
  for (let i = 0; i < 36; i++) {
    const bit = document.createElement("i");
    bit.className = "confetti";
    document.body.append(bit);
    gsap.set(bit, {
      x: left + width / 2,
      y: top,
      visibility: "visible",
      width: 7,
      height: 11,
      borderRadius: 2,
      background: ["#ff2e7a", "#34c77b", "#ff873f", "var(--ink)"][i % 4],
    });
    gsap.to(bit, {
      x: "+=" + gsap.utils.random(-160, 160),
      rotation: gsap.utils.random(-360, 360),
      duration: 1,
      onComplete: () => bit.remove(),
    });
    gsap.to(bit, {
      y: "-=" + gsap.utils.random(40, 180),
      duration: 0.42,
      ease: "power2.out",
    });
    gsap.to(bit, {
      y: "+=230",
      opacity: 0,
      duration: 0.58,
      delay: 0.42,
      ease: "power2.in",
    });
  }
}

export function Phone() {
  const { items, sum } = useContext(Bill);
  const example = sum || receipt[0].price;
  const [chosen, choose] = useState(false);
  const [automatic, setAutomatic] = useState(false);
  const going = chosen || automatic;

  useEffect(() => {
    const update = () => setAutomatic(document.body.hasAttribute("data-rsvp"));
    window.addEventListener("rsvp", update);
    update();
    return () => window.removeEventListener("rsvp", update);
  }, []);
  useEffect(() => {
    if (going) celebrate(document.getElementById("tap")!);
  }, [going]);

  return (
    <div className="device">
      <div className="screen">
        {["invite", "share", "pay"].map((name, i) => (
          <div className={"capture " + name} key={name}>
            <img
              className="light"
              src={"/screens/" + ["light", "share", "pay"][i] + ".jpg"}
              alt=""
            />
            <img
              className="dark"
              src={"/screens/" + ["dark", "sharedark", "paydark"][i] + ".jpg"}
              alt=""
            />
          </div>
        ))}
        <output aria-live="polite">{going ? 5 : 4} going, 1 maybe</output>
        <button
          id="tap"
          aria-label="I’m in — try the dinner party invite"
          aria-pressed={going}
          onClick={() => {
            if (automatic) window.scrollTo(0, 0);
            choose(!going);
          }}
        >
          {going ? "✓ Going" : ""}
        </button>
        <div className="stage" aria-hidden="true">
          <div className="crowd">
            <div className="caption">Dinner tonight</div>
            <b className="counter">30</b>
            <div className="tally">invited</div>
            <div className="guests">
              {Array.from({ length: 30 }, (_, i) => (
                <span key={i}>
                  {["H", "J", "M", "T", "A", "F", "B", "N", "K", "S"][i % 10]}
                </span>
              ))}
            </div>
            <div className="message">I cooked for 30…</div>
          </div>
          <div className="vote">
            <div className="caption">Pick a night</div>
            <b>Dinner party</b>
            <div className="option">
              Friday <strong>3</strong>
              <div />
            </div>
            <div className="option">
              Saturday <strong>7</strong>
              <div />
            </div>
            <div className="message">Saturday it is!</div>
          </div>
          <div className="ticket">
            <strong>DINNER</strong>
            {receipt.map((item, i) => (
              <div key={item.name} className={items[i] ? "selected" : ""}>
                {item.name}
                <span>${item.price}</span>
              </div>
            ))}
            <div>
              Your share<span>${sum}</span>
            </div>
          </div>
          <div className="confirm">
            <div className="caption">
              {sum ? "Dinner · PayID" : "Example · Pasta"}
            </div>
            <b>${example}.00</b>
            <div className="message">${example} sent</div>
            <div className="message">Checking my bank…</div>
            <div className="stamp">Received ✓</div>
          </div>
          <div className="night">
            <div className="caption">Dinner party</div>
            <div className="message">Where’s yours again?</div>
            <div className="message">I’m in!</div>
            <p>Hannah’s place</p>
            <strong>12 Sample St</strong>
          </div>
          <div className="album">
            <div className="caption">Dinner party · Album</div>
            <b>Last night.</b>
            <div className="shutter" />
            <div className="message">Hannah added 3 photos</div>
            <div className="message">Sam added 2 photos</div>
            <div className="message">All 5 in one place ✓</div>
          </div>
        </div>
      </div>
      <div className="bubble ask" aria-hidden="true">
        who’s bringing dessert?
      </div>
      <div className="bubble reply" aria-hidden="true">
        i’ve got cake
      </div>
      <div className="notes" aria-hidden="true">
        <div className="make">
          <span>Dinner party</span>
          <span>Wed 30 Dec · 7pm</span>
          <span>Hannah’s place ✓</span>
        </div>
        <div className="send">
          <span className="fly">Dinner invite ↗</span>
          <span>Got it! See you there.</span>
        </div>
        <div className="answer">
          <span>Sam’s in!</span>
          <span>5 going · 1 maybe</span>
        </div>
        <div className="collect">
          <span>$25 a seat</span>
          <span>PayID request shared ✓</span>
        </div>
      </div>
    </div>
  );
}

const receipt = [
  { name: "Pasta", price: 18 },
  { name: "Fries", price: 8 },
  { name: "Soda", price: 5 },
];
const Bill = createContext<{
  items: boolean[];
  setItems: (items: boolean[]) => void;
  sum: number;
}>({ items: [], setItems: () => {}, sum: 0 });

export function BillProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState([true, false, false]);

  const sum = receipt.reduce(
    (total, item, i) => total + (items[i] ? item.price : 0),
    0,
  );
  return (
    <Bill.Provider value={{ items, setItems, sum }}>{children}</Bill.Provider>
  );
}

export function BillDemo() {
  const { items, setItems, sum } = useContext(Bill);
  const [step, setStep] = useState(0);
  const labels = [
    "Mark $" + sum + " as sent",
    "Switch to the recipient",
    "Confirm $" + sum + " received",
    "Try again",
  ];
  const status = [
    sum ? "Demo only. No money moves." : "Choose at least one item.",
    "Sent in the demo. Only the recipient can confirm.",
    "You’re the recipient. Check your bank first.",
    "You confirmed $" + sum + " received.",
  ];
  return (
    <>
      <fieldset disabled={step !== 0}>
        <legend>Your share</legend>
        {receipt.map(({ name, price }, i) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={items[i]}
              onChange={() => setItems(items.map((v, j) => (i === j ? !v : v)))}
            />
            {name}
            <span>${price}</span>
          </label>
        ))}
      </fieldset>
      <button id="paid" disabled={!sum} onClick={() => setStep((step + 1) % 4)}>
        {labels[step]}
      </button>
      <p id="status" role="status">
        {status[step]}
      </p>
    </>
  );
}
