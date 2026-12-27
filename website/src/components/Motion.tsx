"use client";

import { useEffect } from "react";
import { track } from "@vercel/analytics";
import Lenis from "lenis";
import { gsap, ScrollTrigger, MOTION_OK, useGSAP } from "@/lib/gsap";
import { site } from "@/lib/site";

const get = (selector: string) =>
  document.querySelector<HTMLElement>(selector)!;
const clamp = gsap.utils.clamp(0, 1);
const ease = gsap.parseEase("power2.inOut");

function rsvp(value: boolean) {
  if (document.body.hasAttribute("data-rsvp") === value) return;
  document.body.toggleAttribute("data-rsvp", value);
  window.dispatchEvent(new Event("rsvp"));
}

function story() {
  const root = document.documentElement;
  root.classList.add("motion");
  const phone = get(".device"),
    dot = get("#dot"),
    cursor = get("#cursor");
  const chapters = Array.from(document.querySelectorAll("article"));
  const guests = document.querySelectorAll(".guests span");
  const small = matchMedia("(max-width:760px),(max-aspect-ratio:9/10)");
  const fine = matchMedia("(hover:hover) and (pointer:fine)");
  const lenis = fine.matches
    ? new Lenis({ autoRaf: true, anchors: true })
    : null;
  const pos = (selector: string) => get(selector).getBoundingClientRect();
  let current = "";

  function activate(name: string) {
    if (name === current) return;
    current = name;
    if (!name) delete phone.dataset.view;
    else phone.dataset.view = name;
    if (name === "send")
      gsap.fromTo(
        ".fly",
        { scale: 0 },
        {
          scale: 1,
          xPercent: small.matches ? -32 : -65,
          yPercent: -140,
          duration: 0.65,
        },
      );
    if (name === "night")
      gsap.fromTo(
        ".night strong",
        { filter: "blur(12px)" },
        { filter: "blur(0px)", duration: 0.85 },
      );
    if (name === "split")
      gsap.fromTo(
        ".ticket",
        { yPercent: -110 },
        { yPercent: 0, duration: 0.7 },
      );
  }

  function update() {
    const mobile = small.matches,
      h = innerHeight;
    const opening = pos(".opening");
    const p = clamp(-opening.top / Math.max(1, opening.height - h));
    const turn = ease(clamp((p - 0.48) / 0.52));
    gsap.set(".copy", { autoAlpha: 1 - clamp((p - 0.46) * 5), x: -turn * 100 });
    gsap.set(".result", {
      autoAlpha: clamp((p - 0.75) * 4),
      x: (1 - turn) * 100,
    });
    gsap.set(".hint", { autoAlpha: 1 - clamp(p * 10) });
    gsap.set(".bubble", { autoAlpha: 1 - clamp((p - 0.4) * 4) });
    gsap.set(".logo span", { opacity: p > 0 ? 0 : 1 });
    rsvp(p >= 0.42);
    if (opening.bottom >= h - 1) {
      activate("");
      gsap.set(phone, {
        autoAlpha: 1,
        xPercent: -50,
        yPercent: mobile ? 0 : -50,
        x: 0,
        y: 0,
        scale: 1,
        left: (mobile ? 54 - 9 * turn : 73 - 48 * turn) + "%",
        rotation: (mobile ? 3 : 6) * (1 - 2 * turn),
      });
      const from = pos(".logo span"),
        to = pos("#tap"),
        t = clamp(p / 0.42);
      const x = from.right - 5,
        y = from.bottom - 11 + scrollY;
      dot.textContent = "";
      gsap.set(dot, {
        autoAlpha: t > 0 && p < 0.48 ? 1 : 0,
        backgroundColor: "#ff2e7a",
        x: x + (to.left + to.width * 0.78 - x) * t - 5,
        y: y + (to.top + to.height * 0.5 - y) * t * t - 5,
        scale: 1 + 1.2 * t,
      });
      return;
    }
    const tape = pos(".tape"),
      offset = clamp((h - tape.top) / (h + tape.height));
    gsap.set(".tape div:first-child span", { xPercent: -100 * offset });
    gsap.set(".tape div:last-child span", { xPercent: -100 * (1 - offset) });
    const tops = chapters.map((el) => el.getBoundingClientRect().top);
    const index = tops.filter((top) => top < h * 0.76).length - 1;
    const name = chapters[index]?.dataset.scene || "gap";
    activate(name);
    const t = index < 0 ? 0 : clamp((h * 0.76 - tops[index]) / (0.5 * h));
    const exit = clamp(1 - pos("aside").top / h);
    const side = (index % 2 === 0 ? 1 : -1) * (2 * ease(t) - 1);
    let alpha =
      index < 0
        ? clamp((opening.bottom / h - 0.65) * 3)
        : index === 0
          ? clamp(t * 3)
          : 1;
    if (mobile && index >= 0) {
      const next = tops[index + 1] ?? pos("aside").top;
      alpha *=
        name === "split"
          ? 0
          : clamp((next / h - 0.88) * 10) * clamp((0.46 - tops[index] / h) * 8);
    }
    alpha *= 1 - clamp(exit * 3);
    const x = 50 + (mobile ? 4 : 24) * side;
    gsap.set(phone, {
      autoAlpha: alpha,
      left: x + "%",
      xPercent: -50,
      yPercent: mobile ? 0 : -50,
      rotation: side * (mobile ? 3 : 6),
      scale: 1 - 0.18 * exit,
    });
    if (name === "crowd") {
      for (let i = 10; i < 30; i++) {
        const gone = clamp((t - 0.32) * 3 - (i - 10) * 0.05);
        gsap.set(guests[i], { y: gone * 90, opacity: 1 - gone });
      }
    }
    const word = pos(".word span"),
      bounds = pos(".device");
    const landing = clamp((h - word.top) / Math.max(1, word.height * 0.8));
    const coin = ["collect", "split", "confirm"].includes(name);
    const y = bounds.top + bounds.height * (coin ? 0.78 : 0.85);
    dot.textContent = coin && !landing ? "$" : "";
    gsap.set(dot, {
      autoAlpha: landing === 1 ? 0 : landing ? 1 : name === "crowd" ? 0 : alpha,
      x:
        ((1 - landing) * innerWidth * x) / 100 +
        landing * (word.left + word.width * 0.52) -
        5,
      y: (1 - landing) * y + landing * (word.top + word.height * 0.76) - 5,
      scale: landing ? 1 + landing * word.width * 0.055 : coin ? 3 : 1.6,
      backgroundColor: landing ? "#0b0b0d" : "#ff2e7a",
    });
    gsap.set(".word span", { opacity: landing === 1 ? 1 : 0 });
  }
  function move(e: PointerEvent) {
    const target = (e.target as Element).closest("a,button,summary,label");
    const demo = target?.matches("#tap,#paid");
    cursor.textContent = demo ? (target?.id === "tap" ? "I’m in" : "tap") : "";
    const size = demo ? 50 : target ? 25 : 10;
    gsap.to(cursor, {
      autoAlpha: target && !demo ? 0.45 : 1,
      x: e.clientX,
      y: e.clientY,
      width: size,
      height: size,
      duration: 0.2,
      overwrite: true,
    });
    const link = get(".waitlist"),
      r = link.getBoundingClientRect();
    gsap.to(link, {
      x: target === link ? (e.clientX - r.left - r.width / 2) * 0.1 : 0,
      y: target === link ? (e.clientY - r.top - r.height / 2) * 0.15 : 0,
      overwrite: true,
    });
  }
  const leave = () => gsap.set(cursor, { autoAlpha: 0 });
  if (fine.matches) {
    gsap.set(cursor, { xPercent: -50, yPercent: -50 });
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerleave", leave);
  }
  update();
  if (!scrollY) {
    gsap.from(".screen", {
      y: "85vh",
      rotation: 12,
      duration: 1.05,
      ease: "power4.out",
    });
    gsap.from(".bubble", {
      scale: 0,
      delay: 0.65,
      stagger: 0.16,
      ease: "back.out(2)",
    });
    gsap.from("h1>span,h1>em", {
      opacity: 0,
      y: 25,
      stagger: 0.1,
      duration: 0.55,
    });
  }
  const trigger = ScrollTrigger.create({
    onUpdate: update,
    onRefresh: update,
    end: "max",
  });
  return () => {
    trigger.kill();
    lenis?.destroy();
    root.removeEventListener("pointermove", move);
    root.removeEventListener("pointerleave", leave);
    root.classList.remove("motion");
    activate("");
    rsvp(false);
    gsap.set(
      ".device,.copy,.result,.hint,.bubble,.logo span,.word span,#dot,#cursor,.waitlist,.tape span",
      { clearProps: "all" },
    );
  };
}

export default function Motion() {
  useGSAP(() => {
    const media = gsap.matchMedia();
    media.add(MOTION_OK, story);
    return () => media.revert();
  }, []);
  useEffect(() => {
    const root = document.documentElement,
      theme = get("#theme");
    const reflect = () =>
      theme.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
    reflect();
    function toggle() {
      root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
      reflect();
      try {
        localStorage.setItem("wya-theme", root.dataset.theme);
      } catch {}
    }
    const click = (e: MouseEvent) => {
      if ((e.target as Element).closest("a")?.href === site.waitlistUrl)
        track("Waitlist click");
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target.matches("footer"))
          entry.target.classList.toggle("in-view", entry.isIntersecting);
        else if (entry.isIntersecting) {
          track("Chapter reached", {
            chapter: (entry.target as HTMLElement).dataset.scene!,
          });
          observer.unobserve(entry.target);
        }
      }
    });
    document
      .querySelectorAll("footer,article")
      .forEach((el) => observer.observe(el));
    theme.addEventListener("click", toggle);
    document.addEventListener("click", click);
    return () => {
      observer.disconnect();
      theme.removeEventListener("click", toggle);
      document.removeEventListener("click", click);
    };
  }, []);
  return null;
}
