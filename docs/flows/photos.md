# Photos and album

Each event has a shared album. The Photos tab lists every album you can see; an event's Photos tab shows its album, where Going guests and the host add photos, and anyone who can see the album views and saves them.

Sources: `app/(tabs)/photos.tsx` (`get_my_albums`), `components/album/AlbumTab.tsx` (`pick`, `upload`, delete and save handlers), `components/album/PhotoGrid.tsx`, `components/album/PhotoViewer.tsx`, `hooks/useAlbum.ts` (`get_album`, signed links, live inserts and deletes), `lib/album.ts` (`shrink`, `uploadPhotos`, `signPaths`, `deletePhoto`, `albumClosed`, `canDelete`), `lib/savePhoto.ts` (web) and `lib/savePhoto.native.ts` (iPhone). Database: `add_photo`, `delete_photo`, `album_limits` (30 per person, 300 per event) (`20261012000000_album.sql`), `get_album`, `can_add_photos` (`20261019000000_bills_everyone_album_anytime.sql`), `can_view_photos` (`20261207000300_declined_and_phone.sql`), `get_my_albums` (`20261022000000_collection_links.sql`), `notify_photo_added`, storage policies for the private `album` bucket.

Legend: [README](README.md#how-to-read-these).

## 1. Seeing albums

```mermaid
flowchart TD
  %% src: app/(tabs)/photos.tsx
  T(["Photos tab"]) --> ma[["get_my_albums: events you host or have an RSVP on, not requested or no; hidden collection events left out"]]:::sys
  ma -->|"none"| empty["No albums yet"]
  ma -->|"albums"| mosaic["Mosaics; an album with no photos shows the event poster"]
  mosaic -->|"tap"| ev(("Event page, Photos tab"))

  %% src: hooks/useAlbum.ts, live only while the tab is open
  E(["Event Photos tab"]) --> ga[["get_album: photos, limits, my count, opens and closes"]]:::sys
  ga -->|"can't view: declined, requested, stranger"| PHOE1["PHO-E1: Couldn't load the photos, Try again"]:::err
  ga -->|"network error"| PHOE1
  ga -->|"ok"| sign[["Signed links for thumbnails and full images"]]:::sys
  sign --> grid["Grid: 3 columns on phones, 5 on desktop"]
  grid -->|"someone adds or deletes a photo, live"| grid
  grid -->|"tap"| viewer["Full-screen viewer, swipe"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Adding photos

```mermaid
flowchart TD
  %% src: AlbumTab status line and can_add; can_add_photos = host or Going (not marked absent), until 30 days after the start
  A(["Album"]) --> can{"can_add?"}
  can -->|"no: Maybe, invited"| cant["Only people going can add photos"]
  can -->|"no: more than 30 days after the start"| closed["Closed. You can still view and save photos"]
  can -->|"yes"| left{"Room left: 30 for me, 300 for the album?"}
  left -->|"no"| maxed["You've added all the photos you can"]
  left -->|"yes"| pick["Add: photo library, up to the room left"]
  pick -->|"cancelled"| A
  pick -->|"picked"| loop[["For each photo: shrink to 1600 px plus a 400 px thumb, upload both to album/event/my-id/, then add_photo"]]:::sys
  loop -->|"upload fails, e.g. offline"| PHOE2["PHO-E2: N photos didn't upload, Try again"]:::err
  loop -->|"files missing at add_photo"| PHOE3["PHO-E3: Upload the photo first"]:::err
  loop -->|"no right to add: lost Going meanwhile, album closed"| PHOE4["PHO-E4: You can't add photos to this album right now"]:::err
  loop -->|"album reached 300"| PHOE5["PHO-E5: ALBUM_FULL; the rest are marked failed"]:::err
  loop -->|"I reached 30"| PHOE6["PHO-E6: YOUR_LIMIT; the rest are marked failed"]:::err
  loop -->|"ok"| added[["Row saved; notify_photo_added; others see it live"]]:::sys
  PHOE2 & PHOE3 -->|"Try again: failed ones, up to the room left"| loop
  added --> done(("Uploading N of M, then the grid"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Deleting and saving

```mermaid
flowchart TD
  %% src: AlbumTab, PhotoViewer; lib/album.ts canDelete; delete_photo
  V(["Photo viewer"]) --> del{"I added it, or I'm the host?"}
  del -->|"yes: Delete, then confirm"| dp[["delete_photo, then remove both files"]]:::sys
  dp -->|"not mine and not host, or already gone"| PHOE7["PHO-E7: Could not delete, Photo not found"]:::err
  dp -->|"ok"| gone(("Removed for everyone, live"))
  del -->|"no"| nodel["No delete button"]

  V -->|"Save"| plat{"Platform"}
  plat -->|"web"| dl["Browser download"]
  plat -->|"iPhone"| perm{"Photo library permission?"}
  perm -->|"denied"| PHOE8["PHO-E8: Could not save. wya needs permission to save photos"]:::err
  perm -->|"granted"| lib["Saved to the library"]
  lib --> saved(("Saved: The photo is in your library"))
  dl -->|"fails"| PHOE9["PHO-E9: Could not save"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Saving:** the web downloads the file (`lib/savePhoto.ts`); iPhone asks for photo library access and saves with `expo-media-library` (`lib/savePhoto.native.ts`).
- **Picking:** both use `expo-image-picker` with multiple selection and a limit equal to the room left; on the web the result is `blob:` URLs.
- **Grid:** 5 columns at 1024 px and wider, 3 on phones.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| PHO-H1 | Going guest adds photos | Saved; others see them | `stress_pledges.py` (30 guests adding at once); `rls_check.py` (`add_photo` checks) |
| PHO-H2 | Photos tab lists albums | Only events you're on, no hidden collection events | `rls_check.py`; `test_s1_1b_collection_links.py` ("…not in her albums") |
| PHO-H3 | Host deletes someone's photo | Removed for everyone | `rls_check.py` (`delete_photo`) |
| PHO-E1 | Declined, requester or stranger opens an album | "Couldn't load the photos" | `rls_check.py` (declined checks); none for `get_album` by a declined guest |
| PHO-E2 | Upload fails | Failed count, Try again | none |
| PHO-E3 | `add_photo` before the files exist | Refused | none |
| PHO-E4 | Not allowed to add (Maybe, closed, lost Going) | Refused | none for the 30-day close |
| PHO-E5 | Album reaches 300 | `ALBUM_FULL` | `stress_pledges.py` (limits under load) |
| PHO-E6 | Person reaches 30 | `YOUR_LIMIT` | `stress_pledges.py` |
| PHO-E7 | Delete someone else's photo as a guest | "Photo not found" | `rls_check.py` |
| PHO-E8 | iPhone save without permission | Message pointing to Settings | none |
| PHO-E9 | Web download fails | "Could not save" | none |
