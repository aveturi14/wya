# Home and All events: build spec

**Agreed with the owner on 24 December 2026. Not built** ([#402](https://github.com/aveturi14/wya/issues/402), [#392](https://github.com/aveturi14/wya/issues/392)).

**The drawing:** open [`pages/13-home.html`](pages/13-home.html) in a browser (`npm install` first, for the fonts). Flip light/dark and busy/nothing planned. Stills: [phone](previews/home-phone.jpg), [laptop](previews/home-desktop.jpg). Names, events and pictures are made up.

Where this file and the drawing disagree, this file wins. Where both are silent, ask.

## Why

- Home grew without limit: every coming event listed, and every past event when nothing was coming up.
- A next event with a photo and one without looked like two different designs.
- After the new event page (#396), a colour card on Home would open onto a plain page.

## Decisions

| # | Decision |
|---|---|
| 1 | **No colour card on Home.** Next up is a plain card: title and date. With a photo, the photo sits framed beside them. No colour, blur, shade or haze |
| 2 | **In lists, a photo or the date.** A photo event's row shows a small square of it; without one the day and weekday sit there. No colour tiles with a word |
| 3 | **Two doors.** Home keeps what needs you and what's next; the rest is behind an **All events** row and an **Albums** row |
| 4 | **One row per kind in Needs you** ("You owe Mia $22.75 · and 2 more"), so invites aren't hidden behind debts |
| 5 | **All events is its own page**, with Upcoming · Hosting · Invites · Past. Past is grouped by month |

The invite and "It's live" keep their colour posters. Money is unchanged.

The owner first picked a colour card with the photo on it, then changed to this after seeing it drawn. Don't bring the colour card back.

## Home, phone (under 1024px)

1. Greeting and the Activity bell.
2. **Needs you** (decision 4).
3. **Next up** label with the countdown, then the plain card. The host's italic line stays if they wrote one, as on the event page (not drawn).
4. **Coming up:** 2 rows.
5. **All events** row: "12 more coming · 14 past".
6. **Albums** row: the count and a small stack. It replaces the Recent photos strip.

Nothing planned: greeting, "Plans that actually happen" card, a **Past events** row (opens All events on Past), Albums.

## Home, laptop

Main column: greeting, Next up, Coming up (5 rows), All events. Side column: Needs you, Albums. **Drawn after the owner's yes: show it before building.**

## All events

- Rows: photo or date, title, then "Tue 22 Dec · You went" / "· Hosting". Invites keep their Answer button.
- Phone: no tab bar; a round back button bottom left.
- Laptop: the Events tab stays picked; one centred column.
- A signed-out visitor is sent to sign in, as for Home.

## Not decided (ask first)

- The haze behind "Plans that actually happen": keep or remove ([#371](https://github.com/aveturi14/wya/issues/371)).
- Date blocks elsewhere (Chats, Manage, Ask for money, a person in Money): same rule, or keep colour tiles.
- Tall posters, on the event page and in the small squares ([#408](https://github.com/aveturi14/wya/issues/408)).
- Renaming the laptop event page's "All events" button to "Home", now that All events is a page.

## Build order and checks

Build #392 first, then #402. For each: phone and laptop, light and dark, with and without photos; nothing planned, one event, very busy. Update `tests/components/event/Home.test.tsx`, `docs/flows/home.md`, `docs/redesign/MOTION.md` (M6, the card's breathing glow) and `CLAUDE.md`'s Home description.
