"use client";

import { useEffect } from "react";
import { track } from "@vercel/analytics";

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

  const small = matchMedia("(max-width:760px),(max-aspect-ratio:9/10)");
  const fine = matchMedia("(hover:hover) and (pointer:fine)");
  const pos = (selector: string) => get(selector).getBoundingClientRect();
  let current = "";

  let sequence: gsap.core.Timeline | undefined;

  // Scrolling chooses a scene. The scene then plays on its own clock.
  function activate(name: string, chapter?: HTMLElement) {
    if (name === current) return;
    sequence?.revert();
    current = name;
    if (!name) delete phone.dataset.view;
    else phone.dataset.view = name;
    if (!chapter) return;
    const tl = gsap.timeline({
      defaults: { duration: 0.36, ease: "power3.out" },
    });
    sequence = tl;
    tl.from(
      chapter.querySelectorAll("small,h2,p:not(#status),li"),
      { opacity: 0, y: 22, stagger: 0.075 },
      0,
    );
    const pop = {
      scale: 0.72,
      y: 18,
      opacity: 0,
      stagger: 0.32,
      ease: "back.out(1.6)",
    };
    const notes = phone.querySelectorAll(".notes ." + name + " span");
    if (notes.length) tl.from(notes, pop, 0.4);
    switch (name) {
      case "crowd": {
        const people = phone.querySelectorAll(".guests span");
        const tally = get(".tally"),
          counter = get(".counter");
        const count = { total: 30 };
        counter.textContent = "30";
        tally.textContent = "invited";
        tl.from(people, { scale: 0, stagger: 0.018 }, 0.1)
          .from(".crowd .message", pop, 0.65)
          .to(
            Array.from(people).slice(10),
            { scale: 0, y: 25, opacity: 0, stagger: 0.036 },
            1.12,
          )
          .to(
            count,
            {
              total: 10,
              duration: 1,
              ease: "none",
              onUpdate: () => {
                counter.textContent = String(Math.round(count.total));
                tally.textContent = "showed up";
              },
            },
            1.12,
          )
          .to(".crowd .message", { y: "-55cqw" }, 2.15)
          .from(chapter.querySelector("em")!, { opacity: 0 }, 2);
        break;
      }
      case "make":
        tl.from(
          ".invite",
          { clipPath: "inset(0 0 85% 0)", duration: 1.25 },
          0.15,
        );
        break;
      case "send":
        tl.from(
          ".notes .fly",
          { xPercent: 65, yPercent: -110, duration: 0.5 },
          0.35,
        );
        break;
      case "answer":
        tl.from(
          ".capture.invite",
          { scale: 1.12, transformOrigin: "60% 44%", duration: 0.7 },
          0.1,
        );
        break;
      case "vote":
        tl.from(
          ".option div",
          { scaleX: 0, duration: 0.75, stagger: 0.26 },
          0.24,
        )
          .from(".option strong", { opacity: 0, stagger: 0.26 }, 0.72)
          .from(".vote .message", pop, 1.25);
        break;
      case "collect":
        tl.from(".pay", { yPercent: 20, opacity: 0 }, 0.1);
        break;
      case "split":
        tl.from(".ticket", { yPercent: -125, duration: 0.72 }, 0.12).from(
          ".ticket div",
          { opacity: 0, stagger: 0.16 },
          0.54,
        );
        break;
      case "confirm":
        tl.from(".confirm .message", pop, 0.25).from(
          ".stamp",
          { scale: 2, opacity: 0, rotation: -20 },
          1.22,
        );
        break;
      case "night":
        tl.from(".night .message", pop, 0.15).from(
          ".night strong",
          { filter: "blur(14px)", opacity: 0, duration: 0.6 },
          1,
        );
        break;
      case "album":
        tl.to(
          ".shutter",
          { scale: 0.68, yoyo: true, repeat: 1, duration: 0.15 },
          0.24,
        )
          .fromTo(
            ".album",
            { filter: "brightness(4)" },
            { filter: "brightness(1)" },
            0.45,
          )
          .from(".album .message", pop, 0.65);
    }
  }

  function update() {
    const mobile = small.matches,
      h = innerHeight;
    const opening = pos(".opening");

    const stop = opening.height - pos(".hook").height;
    const p = clamp(-opening.top / Math.max(1, stop));
    const turn = ease(clamp((p - 0.48) / 0.52));
    gsap.set(".copy", { autoAlpha: 1 - clamp((p - 0.46) * 5) });
    gsap.set(".result", {
      autoAlpha: clamp((p - 0.75) * 4),
    });
    gsap.set(".hint", { autoAlpha: 1 - clamp(p * 10) });
    gsap.set(".bubble", { autoAlpha: 1 - clamp((p - 0.4) * 4) });
    gsap.set(".logo span", { opacity: p > 0 ? 0 : 1 });
    rsvp(p >= 0.42);
    if (-opening.top <= stop + 1) {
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
        autoAlpha: t > 0 && t < 1 ? 1 : 0,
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
    // Hold the RSVP phone on the left until its title has cleared.
    const tops = chapters.map((el) => el.getBoundingClientRect().top);
    const index = tops.filter((top) => top < h * 0.5).length - 1;
    const chapter = chapters[index];
    const name = chapter?.dataset.scene || "gap";
    const next = tops[index + 1] ?? pos("aside").top;
    const leaving = clamp((0.86 * h - next) / (0.72 * h));
    const side = index < 0 ? -1 : index % 2 === 0 ? 1 : -1;
    const coming = index < 0 ? 0 : clamp((tops[index] / h - 0.14) / 0.72);
    const slide =
      index < 0 ? -1 : side * (1 - 2 * ease(Math.max(coming, leaving)));
    let alpha = index < 0 ? clamp(1 - (-opening.top - stop) / (0.3 * h)) : 1;
    if (index >= 0) {
      const enter = clamp((0.43 - tops[index] / h) * 4);
      const leave = clamp((next / h - 0.55) * 4);
      alpha = enter * leave;
      // A crossing is safe only in the empty space between the two text blocks.
      const neighbor =
        tops[index] > 0 ? chapters[index - 1] : chapters[index + 1];
      if (!mobile && neighbor) {
        const distance = [chapter, neighbor].map((el) => {
          const rect = el.firstElementChild!.getBoundingClientRect();
          return Math.max(rect.top - h * 0.53, h * 0.53 - rect.bottom);
        });
        const clearance = Math.min(...distance) / h;
        alpha = Math.max(alpha, clamp((clearance - 0.19) * 10));
      }
      if (mobile) {
        alpha *= name === "split" ? 0 : clamp((next / h - 0.91) * 12);
      }
    }
    activate(name, chapter);
    gsap.set(phone, {
      autoAlpha: alpha,
      left: 50 + (mobile ? 4 : 24) * slide + "%",
      xPercent: -50,
      yPercent: mobile ? 0 : -50,
      rotation: slide * (mobile ? 3 : 6),
      scale: 0.92 + 0.08 * alpha - 0.38 * (1 - Math.abs(slide)),
    });
    gsap.set(dot, { autoAlpha: 0 });
    const word = pos(".word");
    const land = clamp((h - word.top) / Math.max(1, word.height * 0.84));
    gsap.set(".word span", {
      opacity: land,
      display: "inline-block",
      yPercent: 0,
      scale: 0.45 + 0.55 * land,
    });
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
    if (small.matches) return;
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
    sequence?.revert();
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
