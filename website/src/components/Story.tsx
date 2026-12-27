"use client";

import { useEffect } from "react";
import { track } from "@vercel/analytics";

import { site } from "@/lib/site";

// Everything that moves: the opening, the photo reel, the either/or stories,
// the glass cursor, the theme switch and the waitlist count.
export default function Story() {
  useEffect(() => {
    const root = document.documentElement;
    const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
      document.querySelector<T>(s)!;
    const $$ = <T extends HTMLElement = HTMLElement>(s: string) => [
      ...document.querySelectorAll<T>(s),
    ];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const small = matchMedia("(max-width: 900px)");
    const header = $(".top");
    const main = $("main");
    const slides = $$(".slide");
    const reel = $$<HTMLImageElement>(".reel img");
    const panels = $$(".panel");
    const still = $("#still");
    root.classList.toggle("motion", !reduced.matches);

    // The header takes its colours from whatever is under it.
    function update() {
      // on a phone the header belongs to the first screen; name what's next
      if (small.matches) {
        const at = Math.round(main.scrollTop / main.clientHeight);
        header.classList.toggle("away", at > 0);
        const next = $(".next");
        const label = next.dataset.names!.split("|")[at];
        next.hidden = !label;
        next.textContent = `${label} ↓`;
        return;
      }
      const here = slides.findLast((s) => s.getBoundingClientRect().top <= 40);
      header.dataset.tone = here?.dataset.tone ?? "photo";
      header.classList.toggle("ink", here?.dataset.tone === "ink");
    }

    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.intersectionRatio >= 0.4)
            entry.target.classList.add("in");
          else if (!entry.isIntersecting)
            entry.target.classList.remove("in");
        }),
      { threshold: [0, 0.4] },
    );
    // phones get the page as it is: nothing waits to arrive while you scroll
    const watch = () =>
      $$("[data-reveal]").forEach((el) =>
        small.matches ? el.classList.add("in") : seen.observe(el),
      );

    // The opening. A click or key skips it.
    let running: Animation[] = [];
    function open() {
      running.forEach((a) => a.cancel());
      running = [];
      delete root.dataset.intro;
      watch();
    }
    if (root.dataset.intro === undefined) watch();
    else {
      const play = (
        el: Element,
        frames: Keyframe[],
        options: KeyframeAnimationOptions,
      ) => {
        const a = el.animate(frames, { fill: "both", ...options });
        running.push(a);
        return a;
      };
      const ease = "cubic-bezier(.5,0,.2,1)";
      play($(".intro .strip"), [{ translate: "0 110svh" }, { translate: "0 0" }], {
        duration: 800,
        easing: "cubic-bezier(.2,.8,.2,1)",
      });
      play($(".intro .strip > div"), [{ translate: "0 0" }, { translate: "0 -60%" }], {
        duration: 2900,
        easing: ease,
      });
      play($(".intro .strip"), [{ opacity: 1 }, { opacity: 0.28 }], {
        duration: 600,
        delay: 1500,
        fill: "forwards",
      });
      play($(".intro .mark"), [{ opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1 }], {
        duration: 600,
        delay: 1700,
        easing: "cubic-bezier(.2,1.2,.4,1)",
      });
      // scaling the whole page is too heavy for a phone
      if (!small.matches)
      play($("main"), [{ scale: 1.35 }, { scale: 1 }], {
        duration: 1000,
        delay: 2900,
        easing: ease,
        fill: "backwards",
      });
      play($(".intro"), [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 3 }], {
        duration: 1000,
        delay: 2900,
        easing: ease,
      }).onfinish = open;
      // half the wait on a phone
      if (small.matches) running.forEach((a) => (a.playbackRate = 1.8));
    }

    // Photos dissolve slowly. No flashes or hard cuts.
    let shot = 0;
    const slideshow = setInterval(() => {
      if (reduced.matches || root.classList.contains("still")) return;
      reel[shot].classList.remove("on");
      shot = (shot + 1) % reel.length;
      reel[shot].classList.add("on");
    }, 5000);

    // The phone layout reveals all sections immediately. Time the tour separately
    // so the visitor always sees the vote first, even after a long look at the hero.
    const story = $("#story");
    const playback = $(".playback");
    const tour = new IntersectionObserver(([entry]) => {
      story.toggleAttribute("data-viewing", entry.intersectionRatio >= 0.6);
    }, { threshold: 0.6 });
    tour.observe(story);
    function visibility() {
      story.toggleAttribute("data-away", document.hidden);
    }
    visibility();
    document.addEventListener("visibilitychange", visibility);
    function hold(on: boolean, manual = false) {
      story.toggleAttribute("data-manual", manual);
      story.toggleAttribute("data-held", on);
      playback.textContent = on ? "Play demo" : "Pause demo";
    }
    function pause(on: boolean) {
      hold(on);
      root.classList.toggle("still", on);
      still.textContent = on ? "Play" : "Pause";
    }
    function step(panel: HTMLElement, i: number) {
      panel.querySelectorAll(".steps li").forEach((li, n) => {
        li.classList.toggle("on", n === i);
        const button = li.querySelector("button")!;
        if (n === i) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      panel
        .querySelectorAll(".shot")
        .forEach((s, n) => {
          s.toggleAttribute("data-on", n === i);
          s.setAttribute("aria-hidden", String(n !== i));
        });
    }
    function show(id: string, scroll = true) {
      panels.forEach((p) => p.toggleAttribute("data-off", p.id !== id));
      $$("[data-go]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.go === id)),
      );
      $$(".seg").forEach((s) => s.classList.toggle("two", id === panels[1].id));
      step(document.getElementById(id)!, 0);
      if (scroll) story.scrollIntoView();
    }
    function advance(panel: HTMLElement) {
      const items = [...panel.querySelectorAll(".steps li")];
      const next = items.findIndex((li) => li.classList.contains("on")) + 1;
      if (next < items.length) step(panel, next);
      else {
        const following = panels[(panels.indexOf(panel) + 1) % panels.length];
        const focused = panel.contains(document.activeElement);
        show(following.id, false);
        if (focused) following.querySelector<HTMLElement>(".advance")!.focus({ preventScroll: true });
      }
    }
    function filled(e: AnimationEvent) {
      if (!e.animationName.startsWith("fill") || story.hasAttribute("data-held")) return;
      const panel = (e.target as Element).closest<HTMLElement>(".panel:not([data-off])");
      if (panel && (e.target as Element).matches(".steps li.on")) advance(panel);
    }

    // The new palette grows as a circle out of the logo.
    function theme(x: number, y: number) {
      const next = root.dataset.theme === "dark" ? "light" : "dark";
      const apply = () => {
        root.dataset.theme = next;
        try {
          localStorage.setItem("wya-theme", next);
        } catch {}
      };
      if (!document.startViewTransition || reduced.matches) return apply();
      const radius = Math.hypot(
        Math.max(x, innerWidth - x),
        Math.max(y, innerHeight - y),
      );
      document.startViewTransition(apply).ready.then(() =>
        root.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${radius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 700,
            easing: "cubic-bezier(0.65, 0, 0.35, 1)",
            pseudoElement: "::view-transition-new(root)",
          },
        ),
      );
    }

    function click(e: MouseEvent) {
      if (root.dataset.intro !== undefined) return open();
      const target = e.target as Element;
      if (target.closest(".next")) {
        const at = Math.round(main.scrollTop / main.clientHeight);
        slides[at + 1]?.scrollIntoView({
          behavior: reduced.matches ? "auto" : "smooth",
        });
      }
      // #top is the scrolling frame itself on a phone, so go to its first screen
      if (small.matches && target.closest('a[href="#top"]'))
        slides[0].scrollIntoView();
      const logo = target.closest("#theme");
      if (logo) {
        const r = logo.getBoundingClientRect();
        theme(r.left + r.width / 2, r.top + r.height / 2);
      }
      if (target.closest("#still")) pause(!root.classList.contains("still"));
      if (target.closest(".playback")) {
        if (root.classList.contains("still")) pause(false);
        else hold(!story.hasAttribute("data-held"));
      }
      if (target.closest(".advance")) {
        if (story.hasAttribute("data-held")) hold(true, true);
        advance(target.closest<HTMLElement>(".panel")!);
      }
      const go = target.closest<HTMLElement>("[data-go]")?.dataset.go;
      if (go) {
        if (story.hasAttribute("data-held")) hold(true, true);
        show(go);
      }
      const picked = target.closest(".steps button")?.parentElement;
      if (picked) {
        // Jump straight into the action unless the visitor paused the tour.
        if (story.hasAttribute("data-held")) hold(true, true);
        step(
          picked.closest<HTMLElement>(".panel")!,
          [...picked.parentElement!.children].indexOf(picked),
        );
      }
      if (target.closest("a")?.href === site.waitlistUrl)
        track("Waitlist click");
    }
    function key() {
      if (root.dataset.intro !== undefined) open();
    }

    // One glass cursor that changes shape for whatever it is over.
    const fine = matchMedia("(pointer: fine)").matches && !reduced.matches;
    let mx = -200;
    let my = -200;
    let down = false;
    let frame = 0;
    let cleanupGlass: (() => void) | undefined;
    function move(e: PointerEvent) {
      if (e.pointerType === "touch") return;
      mx = e.clientX;
      my = e.clientY;
      if (fine) $(".glass").hidden = false;
    }
    const press = (e: PointerEvent) => (down = e.type === "pointerdown");
    if (fine) {
      root.classList.add("has-glass");
      const blob = $(".glass .blob");
      const dot = $(".glass .dot");
      const say = $(".glass .say");
      let x = mx;
      let y = my;
      let w = 46;
      let h = 46;
      let pulled: HTMLElement | null = null;
      const glass = $(".glass");
      const hide = () => { glass.hidden = true; };
      hide();
      document.addEventListener("pointerleave", hide);
      window.addEventListener("blur", hide);
      cleanupGlass = () => {
        document.removeEventListener("pointerleave", hide);
        window.removeEventListener("blur", hide);
      };
      const draw = () => {
        const under = document.elementFromPoint(mx, my);
        const phone = under?.closest<HTMLElement>(".phone");
        const hit =
          phone ??
          under?.closest<HTMLElement>("img[data-view], button, a, summary") ??
          null;
        let tx = mx;
        let ty = my;
        let tw = 46;
        let th = 46;
        let radius = "50%";
        let mode = "";
        const q = hit?.getBoundingClientRect();
        if (phone) {
          mode = "lens";
          tw = th = 34;
        } else if (q && hit!.matches("img")) {
          mode = "view";
          tx = q.x + q.width / 2;
          ty = q.y + q.height / 2;
          tw = q.width + 18;
          th = q.height + 18;
          radius = "18px";
        } else if (q && q.width < 240 && q.height < 80) {
          mode = "wrap";
          tx = q.x + q.width / 2 + (mx - q.x - q.width / 2) * 0.15;
          ty = q.y + q.height / 2 + (my - q.y - q.height / 2) * 0.15;
          tw = q.width + 14;
          th = q.height + 14;
          radius = "99px";
        }
        const magnet = hit?.matches(".magnet") ? hit : null;
        if (pulled && pulled !== magnet) pulled.style.translate = "";
        pulled = magnet;
        if (magnet && q)
          magnet.style.translate = `${(mx - q.x - q.width / 2) * 0.2}px ${(my - q.y - q.height / 2) * 0.3}px`;
        if (phone) {
          w = h = tw;
          x = tx;
          y = ty;
        }
        const vx = tx - x;
        const vy = ty - y;
        x += vx * 0.22;
        y += vy * 0.22;
        w += (tw - w) * 0.22;
        h += (th - h) * 0.22;
        // It stretches a little in the direction it is travelling.
        const stretch = mode ? 0 : Math.min(0.35, Math.hypot(vx, vy) / 260);
        const squeeze = down ? 0.85 : 1;
        blob.dataset.mode = mode;
        Object.assign(blob.style, {
          width: `${w}px`,
          height: `${h}px`,
          borderRadius: radius,
          translate: `${x - w / 2}px ${y - h / 2}px`,
          rotate: stretch ? `${Math.atan2(vy, vx)}rad` : "0rad",
          scale: `${(1 + stretch) * squeeze} ${(1 - stretch * 0.6) * squeeze}`,
        });
        dot.style.translate = `${mx - 3}px ${my - 3}px`;
        const words = (under as HTMLElement | null)?.dataset.reply;
        say.style.opacity = words ? "1" : "0";
        if (words) say.textContent = words;
        say.style.translate = `${mx + 20}px ${my + 22}px`;
        frame = requestAnimationFrame(draw);
      };
      frame = requestAnimationFrame(draw);
    }

    // Photo rows drift opposite ways and loop; a swipe or drag moves them too.
    // Only rows on screen do any work, and a finger on a row is left alone.
    const rows = $$(".marquee").map((el, i) => ({
      el,
      way: i ? -1 : 1,
      at: 1,
      seen: false,
      held: 0,
      down: false,
    }));
    const onScreen = new IntersectionObserver((entries) =>
      entries.forEach(
        (entry) =>
          (rows.find((r) => r.el === entry.target)!.seen =
            entry.isIntersecting),
      ),
    );
    rows.forEach((r) => onScreen.observe(r.el));
    let last = performance.now();
    let drifting = 0;
    function drift(now: number) {
      const moved = Math.min(now - last, 50) * 0.032;
      last = now;
      for (const row of rows) {
        const { el } = row;
        if (!row.seen) continue;
        // half the row is one exact repeat, so jumping by it cannot be seen
        const half = el.scrollWidth / 2;
        const real = el.scrollLeft;
        // it moved without us: a swipe or its momentum, so wait for it to end
        if (Math.abs(real - row.at) > 2) {
          row.at = real;
          row.held = now + 250;
        }
        if (row.down) continue;
        if (
          now >= row.held &&
          !reduced.matches &&
          !root.classList.contains("still") &&
          !(fine && el.matches(":hover"))
        )
          row.at += moved * row.way;
        row.at = ((((row.at - 1) % half) + half) % half) + 1;
        if (Math.abs(real - row.at) >= 0.5) el.scrollLeft = row.at;
      }
      drifting = requestAnimationFrame(drift);
    }
    drifting = requestAnimationFrame(drift);
    // a finger on a row holds it; letting go sets it off again
    function touch(e: Event) {
      const row = rows.find((r) => r.el.contains(e.target as Node));
      if (row) row.down = e.type === "touchstart";
    }
    function drag(e: PointerEvent) {
      const row = (e.target as Element).closest?.(".marquee");
      if (e.pointerType !== "mouse" || !row || !e.buttons) return;
      row.scrollLeft -= e.movementX;
    }

    update();
    addEventListener("scroll", update, { passive: true });
    main.addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update);
    document.addEventListener("click", click);
    document.addEventListener("keydown", key);
    document.addEventListener("animationend", filled);
    document.addEventListener("pointermove", move);
    document.addEventListener("pointermove", drag);
    document.addEventListener("touchstart", touch, { passive: true });
    document.addEventListener("touchend", touch);
    document.addEventListener("touchcancel", touch);
    document.addEventListener("pointerdown", press);
    document.addEventListener("pointerup", press);
    return () => {
      removeEventListener("scroll", update);
      main.removeEventListener("scroll", update);
      removeEventListener("resize", update);
      document.removeEventListener("click", click);
      document.removeEventListener("keydown", key);
      document.removeEventListener("animationend", filled);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointermove", drag);
      document.removeEventListener("touchstart", touch);
      document.removeEventListener("touchend", touch);
      document.removeEventListener("touchcancel", touch);
      onScreen.disconnect();
      cancelAnimationFrame(drifting);
      document.removeEventListener("pointerdown", press);
      document.removeEventListener("pointerup", press);
      cleanupGlass?.();
      cancelAnimationFrame(frame);
      clearInterval(slideshow);
      tour.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      seen.disconnect();
      root.classList.remove("motion", "has-glass");
    };
  }, []);
  return null;
}
