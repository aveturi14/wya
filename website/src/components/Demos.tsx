"use client";

import { useEffect, useState } from "react";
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
          <div className="guests">
            {Array.from({ length: 30 }, (_, i) => (
              <span key={i} />
            ))}
          </div>
          <div className="vote">
            <b>Friday?</b>
            <br />
            •••
            <br />
            <b>Saturday?</b>
            <br />
            •••••••
          </div>
          <div className="ticket">
            {
              "DINNER\n──────────────\nPasta      $18\nFries       $8\nSoda        $5\n──────────────\nTotal      $31"
            }
          </div>
          <div className="confirm">
            <b>
              Bank to
              <br />
              bank.
            </b>
            <div className="stamp">Recipient checks</div>
          </div>
          <div className="night">
            <b>I’m in.</b>
            <p>Hannah’s place</p>
            <strong>12 Sample St</strong>
          </div>
          <div className="album">
            <b>Last night.</b>
            <p>One shared album.</p>
          </div>
        </div>
      </div>
      <div className="bubble ask" aria-hidden="true">
        who’s bringing dessert?
      </div>
      <div className="bubble reply" aria-hidden="true">
        i’ve got cake
      </div>
      <div className="fly" aria-hidden="true">
        Dinner invite ↗
      </div>
    </div>
  );
}

const receipt = [
  { name: "Pasta", price: 18 },
  { name: "Fries", price: 8 },
  { name: "Soda", price: 5 },
];
export function BillDemo() {
  const [items, setItems] = useState([true, false, false]);
  const [step, setStep] = useState(0);
  const sum = receipt.reduce(
    (total, item, i) => total + (items[i] ? item.price : 0),
    0,
  );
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
