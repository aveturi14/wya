import { site } from "@/lib/site";

export const metadata = { title: "Privacy · wya" };

export default function Page() {
  return (
    <main className="info">
      <a href="/">← wya.</a>
      <h1>Privacy</h1>
      <details open>
        <summary>What does wya keep?</summary>Your email and name, and your
        phone number, profile photo and PayID if you add them. Also your events,
        RSVPs and notes, votes, groups, chat messages, photos, receipts, bills,
        records of who paid what, and when a money link is opened. If you answer
        “Can’t go” without an account, the host sees the name and note you
        leave.
      </details>
      <details open>
        <summary>Can everyone see my address?</summary>No. The host and guests
        who are invited, going or maybe can see it. People waiting for approval
        can’t. Anyone who declines loses access to the address and the photos.
      </details>
      <details open>
        <summary>Who can see what I share?</summary>Guests can see who’s coming,
        with names and profile photos. The chat is for the host and people who
        are going or maybe. Album photos are for the host and guests who haven’t
        declined. Only you and the host see your RSVP note. Other people can’t
        see your phone number or your account email.
      </details>
      <details open>
        <summary>Who can see my PayID, payments and receipts?</summary>People who
        owe you can see your PayID while they owe you. A payment’s history is
        visible to the person paying and the person being paid. The people in a
        bill or collection can also see who has paid. A receipt is yours alone
        until you share it. Then everyone on the event’s guest list can see it.
      </details>
      <details open>
        <summary>What can someone with my link see?</summary>An invite link shows
        the title, date, venue name, host’s name, cover photo, how many are
        coming and the host’s public note or deposit, if there is one. It never
        shows the address. A money link shows what’s being collected, who’s
        asking, how many have joined and paid, and the event’s photo.
      </details>
      <details open>
        <summary>Are my photos private?</summary>Album and receipt photos are
        limited to the people above. Profile photos, event cover and venue
        photos, and pictures sent in chat can be opened by anyone who has the
        picture’s direct link.
      </details>
      <details open>
        <summary>How are receipts read?</summary>Receipt scanning is available in
        the iPhone app. The text is read on your phone with Apple’s text
        recognition, and the photo isn’t sent to OpenAI or any other AI service.
        The photo is saved with the bill. On the web, type or paste your bill
        instead.
      </details>
      <details open>
        <summary>What happens when I report something?</summary>The wya team
        reads your report and can see it came from you. We don’t tell the host
        or the person you reported who sent it. We keep the report and a copy of
        the reported message, even if the message or an account is deleted
        later. For a photo, we keep a note of which one it was, not a copy.
      </details>
      <details open>
        <summary>Does wya take my money?</summary>No. You pay through your bank
        using PayID. The person getting paid checks their bank and confirms it.
        Tapping “I’ve paid” waits for that confirmation. Transfers and refunds
        happen outside wya.
      </details>
      <details open>
        <summary>Do you track me?</summary>The app has no analytics or
        advertising tools. This website counts page views and waitlist button
        clicks with Vercel Web Analytics. The waitlist is a Google Form.
      </details>
      <details open>
        <summary>What happens when something breaks?</summary>The app sends an
        error report to Sentry, a crash reporting service: the error, where in
        the code it happened, and your device, system and app version. We blank
        out emails, phone numbers, links, codes and amounts where we can spot
        them. We don’t attach your name or account.
      </details>
      <details open>
        <summary>Who else handles my data?</summary>Supabase stores the data and
        files in Sydney, Australia, and handles sign-in. Expo hosts the web app and Vercel hosts this
        website. Sign-in codes are sent through Gmail. If you tap for directions,
        the address goes to the maps app you use.
      </details>
      <details open>
        <summary>Can I get a copy of my data?</summary>Yes. Open You and tap
        “Download my data”. It includes your profile, email, PayID, events,
        RSVPs, messages, votes, groups, bills and payments. It doesn’t include
        the picture files.
      </details>
      <details open>
        <summary>Can I delete my account?</summary>Yes. Open You and tap “Delete
        account”. First delete your upcoming events, close your open collections,
        send any refunds you owe and settle what you owe. Money owed to you is let off.
      </details>
      <details open>
        <summary>What happens when I delete it?</summary>Your name, email, phone
        number, profile photo, PayID, groups, chat messages and pictures, album
        photos and receipt photos are removed, and you’re taken off upcoming
        events. Past events, RSVPs, votes, bills and payment records stay for the
        other people, shown as “Deleted user”. Event cover and venue photos you
        added also stay. So do reports to the wya team, with a copy of any
        message that was reported.
      </details>
      <details open>
        <summary>Who do I ask about my data?</summary>The wya team, at{" "}
        <a href={`mailto:${site.email}`}>{site.email}</a>.
      </details>
    </main>
  );
}
