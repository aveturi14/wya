# Photos and album

Each event has a shared album. The Photos tab lists every album you can see; an event's Photos tab shows its album, where Going guests and the host add photos, and anyone who can see the album views and saves them.

Sources: `src/app/(tabs)/photos.tsx` (`get_my_albums`), `src/components/album/AlbumTab.tsx` (`pick`, `upload`, delete and save handlers), `src/components/album/PhotoGrid.tsx`, `src/components/album/PhotoViewer.tsx`, `src/hooks/useAlbum.ts` (`get_album`, signed links, live inserts and deletes), `src/lib/album.ts` (`shrink` to 2560 px plus a 720 px thumb, `uploadPhotos`, `signPaths` with one-hour links, `deletePhoto`, `albumOpen`, `albumClosed`, `canDelete`), `src/lib/savePhoto.ts` (web) and `src/lib/savePhoto.native.ts` (iPhone). Database: `add_photo`, `delete_photo`, `album_limits` (30 per person, 300 per event) (`20261012000000_album.sql`), `get_album`, `can_add_photos` (`20261019000000_bills_everyone_album_anytime.sql`), `can_view_photos` (`20261207000300_declined_and_phone.sql`), `get_my_albums` (`20270103000500_album_thumbnails.sql`), `notify_photo_added`, storage policies for the private `album` bucket.

Legend: [README](README.md#how-to-read-these).

## 1. Seeing albums

```mermaid
flowchart TD
  %% src: src/app/(tabs)/photos.tsx
  home(["Home"]) -->|"Albums row"| T
  you(["You"]) -->|"Albums"| T
  desk(["Desktop top bar"]) -->|"Photos"| T
  T(["Albums page (headed Photos on desktop), on every focus or pull to refresh"]) --> spin["Spinner on the first load"]
  spin --> ma[["get_my_albums: events you host or have an RSVP on, not requested or no; hidden collection events left out; thumbnails skip people you hid and photos you reported"]]:::sys
  ma -->|"listed only if it has photos, or started less than 30 days ago"| which{"Any albums?"}
  ma -->|"upcoming with no photos, or closed with none"| PHOE12["PHO-E12: Not listed, though you can already add photos on the event"]
  ma -->|"call fails, e.g. offline"| PHOE10["PHO-E10: Couldn't load your albums, with Try again"]:::err
  which -->|"none"| empty["No albums yet: once an event starts, everyone going can add photos"]
  which -->|"albums"| feat["Phones: newest event big, the rest in pairs. Desktop: three per row"]
  feat --> tiles[["Signed links for the thumbnails; a mosaic shows three"]]:::sys
  tiles -->|"signing fails"| PHOE11["PHO-E11: Tiles in the event's colours, no pictures; retried next focus"]:::err
  tiles -->|"ok"| shown["Mosaic, name, count and date; an album with no photos shows its cover or the event colours"]
  shown -->|"tap"| ev(("Event page, Photos tab"))

  %% src: src/hooks/useAlbum.ts, live only while the tab is open
  E(["Event Photos tab"]) --> ga[["get_album: photos, limits, my count, opens and closes"]]:::sys
  ga -->|"can't view: declined, requested, stranger"| PHOE1["PHO-E1: Couldn't load the photos, Try again"]:::err
  ga -->|"network error"| PHOE1
  PHOE1 -->|"Try again"| ga
  ga -->|"loaded before, then access lost: declined or removed"| PHOE17["PHO-E17: Album clears on the next refetch; cached links work up to an hour"]:::err
  ga -->|"ok"| sign[["Signed links for thumbnails and full images"]]:::sys
  sign --> grid["Grid: 3 columns on phones, 5 on desktop"]
  grid -->|"someone adds or deletes a photo, live: section 5"| grid
  ga -->|"no photos"| none["No photos yet; or No photos were added once closed"]
  grid -->|"tap"| viewer["Black viewer: swipe, who and when, Save"]
  grid -->|"Save all, shown from two photos"| all[["Saves each photo in turn"]]:::sys
  viewer -->|"Close, or a long pull down (M16)"| grid
  viewer -->|"••• on someone else's photo: report, hide, and for the host remove"| safe(("chat.md section 10"))
  ga -->|"the host turned photos off for me"| off["Photos are off for you"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 2. Adding photos

```mermaid
flowchart TD
  %% src: AlbumTab status line and can_add; can_add_photos = host or Going (not marked absent), until 30 days after the start
  A(["Album"]) --> can{"can_add?"}
  can -->|"no: Maybe, invited"| PHOE13["PHO-E13: Only people going can add photos; empty album says Say I'm in to add yours"]
  can -->|"no: Going but marked as not there in Who came?"| PHOE14["PHO-E14: Only people going can add photos"]
  can -->|"no: more than 30 days after the start"| closed["Closed. You can still view and save photos"]
  can -->|"yes, before the start: albums open when the event is made"| PHOH4["PHO-H4: Upcoming event, add photos early"]
  PHOH4 --> left
  %% src: AlbumTab status; opens_at is created_at since 20261019000000, so this never shows now
  can -->|"no: before opens_at"| PHOE22["PHO-E22: Opens date; unreachable today"]
  can -->|"yes"| left{"Room left: 30 for me, 300 for the album?"}
  left -->|"no"| maxed["You've added all the photos you can"]
  left -->|"yes"| pick["Add: photo library, up to the room left"]
  pick -->|"cancelled"| A
  pick -->|"picked"| loop[["For each photo: shrink to 2560 px plus a 720 px thumb, upload both to album/event/my-id/, then add_photo"]]:::sys
  loop -->|"shrink or upload fails, e.g. offline; both files removed"| PHOE2["PHO-E2: N photos didn't upload, with the first error, Try again"]:::err
  loop -->|"some ok, some failed"| PHOE15["PHO-E15: Added ones show; failed count and Try again for the rest"]:::err
  loop -->|"leave the page or tab mid-upload"| PHOE16["PHO-E16: Keeps going while the app is open; a closed web tab stops it, maybe leaving a file with no photo"]:::err
  loop -->|"files missing at add_photo"| PHOE3["PHO-E3: Upload the photo first"]:::err
  loop -->|"no right to add: lost Going meanwhile, album closed; storage may refuse the file first"| PHOE4["PHO-E4: You can't add photos to this album right now"]:::err
  loop -->|"album reached 300"| PHOE5["PHO-E5: ALBUM_FULL; the rest are marked failed"]:::err
  loop -->|"I reached 30"| PHOE6["PHO-E6: YOUR_LIMIT; the rest are marked failed"]:::err
  loop -->|"ok"| added[["Row saved; notify_photo_added; others see it live"]]:::sys
  PHOE2 & PHOE3 & PHOE15 -->|"Try again: failed ones, up to the room left; hidden when no room"| loop
  added --> done(("Uploading N of M, then the grid"))

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 3. Deleting and saving

```mermaid
flowchart TD
  %% src: AlbumTab, PhotoViewer; src/lib/album.ts canDelete; delete_photo
  V(["Photo viewer"]) --> del{"I added it, or I'm the host?"}
  del -->|"yes: More, Delete photo, then confirm"| dp[["delete_photo, then remove both files"]]:::sys
  dp -->|"not mine and not host, or already gone"| PHOE7["PHO-E7: Could not delete, Photo not found"]:::err
  dp -->|"ok"| gone(("Removed for everyone, live"))
  dp -->|"row deleted, file removal fails"| PHOE21["PHO-E21: Photo gone; files may stay in storage, not reported"]:::err
  gone -->|"viewer open"| PHOE19["PHO-E19: Viewer moves to the nearest photo; closes when none are left"]
  V -->|"cancel the confirm"| V
  del -->|"no"| nodel["No More button"]

  V -->|"Save"| plat{"Platform"}
  plat -->|"web"| dl["PHO-H6: Browser download, no message"]
  V -->|"Save with no link, or the link expired after an hour"| PHOE20["PHO-E20: Could not save"]:::err
  plat -->|"iPhone"| perm{"Photo library permission?"}
  perm -->|"denied"| PHOE8["PHO-E8: Could not save. wya needs permission to save photos"]:::err
  perm -->|"granted"| lib["Saved to the library"]
  lib --> saved(("PHO-H5: Saved, The photo is in your library"))
  lib -->|"download or library add fails"| PHOE9
  dl -->|"fails"| PHOE9["PHO-E9: Could not save, in plain words"]:::err

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 4. Who can do what

```mermaid
flowchart TD
  %% src: can_view_photos (20261207000300), can_add_photos (20261019000000), delete_photo, storage policies on album; event_blocks (20270103000100)
  R(["Opens an event's Photos tab"]) --> who{"Who am I here?"}
  who -->|"signed out"| login(("Login first: auth.md"))
  who -->|"stranger"| nf(("Event not found: event.md EVT-E1"))
  who -->|"requested"| PHOE1a["Couldn't load the photos: PHO-E1"]:::err
  who -->|"declined, no"| PHOE1a
  who -->|"invited, not answered"| view["View and save; no Add"]
  who -->|"maybe"| view
  who -->|"going, not marked absent"| add["View, save, add up to 30; delete own"]
  who -->|"host"| host["View, save, add up to 30; delete anyone's"]
  add & host --> when{"Event state"}
  when -->|"upcoming or under 30 days after the start"| open["Album open for adding"]
  when -->|"30 days or more after the start"| closed["Closed: view and save only"]
  when -->|"event deleted"| gone(("Album and files removed with it: event.md section 4"))
  view & add -->|"host removes them from photos"| PHOE24["PHO-E24: Can't see, add or delete photos there; told who did it; their photos stay"]:::err
  add -->|"later says Can't go or is removed"| PHOE18["PHO-E18: Their photos stay in the album; they can't open it to delete them; the host still can"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## 5. Live updates and Activity

```mermaid
flowchart TD
  %% src: src/hooks/useAlbum.ts live only while the event's Photos tab is chosen; notify_photo_added trigger
  N(["Someone's add_photo saves a row"]) --> trig[["notify_photo_added: host and everyone Going, except the uploader"]]:::sys
  trig -->|"they have an unread photos note for this event"| bump[["Same note: count and uploaders go up, moved to the top"]]:::sys
  trig -->|"no unread note"| newn[["New photos added note in Activity"]]:::sys
  N --> rt[["Realtime insert, filtered to this event"]]:::sys
  rt -->|"Photos tab open"| wait["Reload at most every 1.5 seconds"]
  wait --> PHOH7["PHO-H7: New photos appear, newest first; viewer stays on the photo you're looking at"]
  rt -->|"tab not open"| later["Count in the tab label updates on the next focus"]
  D(["Someone deletes a photo"]) --> rtd[["Realtime delete, every photo, id only"]]:::sys
  rtd -->|"Photos tab open"| drop["Dropped by id if it's in this album"]

  classDef err fill:#fde2e1,stroke:#c0392b,color:#000
  classDef sys fill:#eef1fb,stroke:#5560a0,color:#000
```

## Platform differences

- **Saving:** the web downloads the file (`src/lib/savePhoto.ts`); iPhone asks for photo library access and saves with `expo-media-library` (`src/lib/savePhoto.native.ts`).
- **Picking:** both use `expo-image-picker` with multiple selection and a limit equal to the room left; on the web the result is `blob:` URLs.
- **Grid:** 5 columns at 1024 px and wider, 3 on phones.
- **Photos tab:** three albums per row at 1024 px and wider; one big, then pairs, on phones.
- **Viewer:** arrows on wide screens, swipe on phones (`useGalleryControls`); pull down with a finger to close (`useDismissPull`). A mouse drag downwards does nothing; desktop has Close and Esc.
- **Back:** phones show no tab bar on Photos, with Back to the previous screen, or Home when there is none. Desktop keeps the top bar.
- **Shrinking:** both re-encode to JPEG with `expo-image-manipulator` (full 2560 px long edge, thumb 720 px), which also drops location data.
- **Saved message:** iPhone says "Saved"; the web shows nothing beyond the browser's download.

## Coverage

| ID | Path | Expected result | Existing test |
|---|---|---|---|
| PHO-H1 | Going guest adds photos | Saved; others see them | `stress_pledges.py` (30 guests adding at once); `rls_check.py` (`add_photo` checks) |
| PHO-H2 | Photos tab lists albums | Only events you're on, no hidden collection events | `rls_check.py`; `test_s1_1b_collection_links.py` ("…not in her albums") |
| PHO-H3 | Host deletes someone's photo | Removed for everyone | `rls_check.py` ("the host can delete anyone's photo", "…and its files") |
| PHO-E1 | Declined, requester or stranger opens an album | "Couldn't load the photos" | `test_8_07` ("a declined time voter still cannot see photos"); `rls_check.py` ("a stranger can't see it"); `tests/e2e/guest.spec.ts` (declined, web); none for a requester |
| PHO-E2 | Upload fails | Failed count, Try again | none |
| PHO-E3 | `add_photo` before the files exist | Refused | `rls_check.py` ("a photo can't be registered without its files") |
| PHO-E4 | Not allowed to add (Maybe, closed, lost Going) | Refused | `rls_check.py` ("the album is closed 30 days after the start", "a no-show can't add photos") |
| PHO-E5 | Album reaches 300 | `ALBUM_FULL` | none (`stress_pledges.py` only reaches `YOUR_LIMIT`) |
| PHO-E6 | Person reaches 30 | `YOUR_LIMIT` | `rls_check.py` ("the 31st is refused (YOUR_LIMIT)"); `stress_pledges.py` ("the extras are refused with YOUR_LIMIT") |
| PHO-E7 | Delete someone else's photo as a guest | "Photo not found" | `rls_check.py` ("a guest can't delete someone else's photo", "…or remove its file") |
| PHO-E8 | iPhone save without permission | Message pointing to Settings | none |
| PHO-E9 | Web download, or the iPhone download or library add, fails | "Could not save" in plain words (`friendlyError`) | `tests/components/media/album.test.tsx` |
| PHO-H4 | Host or Going guest adds photos before the event starts | Allowed; albums open when the event is made | `rls_check.py` ("a Going guest can add a photo before the party starts (albums open at creation)") |
| PHO-H5 | iPhone save with permission | Saved to the library, "Saved" | none |
| PHO-H6 | Web save | Browser download, no message | none |
| PHO-H7 | Someone adds or deletes a photo while the tab is open | Appears within about 1.5 s, or disappears | none |
| PHO-H8 | Photos added notification | One unread note per person per event, counting up; host and Going only, not the uploader | `rls_check.py` ("the host gets one bundled notification that counts all 30", "guests who aren't going aren't notified", "you're not notified about your own photos") |
| PHO-E10 | Photos tab can't load (offline) | "Couldn't load your albums" with Try again | `tests/components/media/PhotosScreen.test.tsx` |
| PHO-E11 | Thumbnail links can't be made | Coloured tiles without pictures; retried on focus | none |
| PHO-E12 | Upcoming album with no photos, or a closed one with none | Not listed on the Photos tab | `rls_check.py` ("Photos tab: an upcoming album with no photos isn't listed", "Photos tab: a long-closed album with no photos isn't listed") |
| PHO-E13 | Maybe or invited guest | Views and saves; no Add; "Only people going can add photos" | `rls_check.py` ("the host and invited guests can see it", "Photos tab: an invited guest (Maybe) sees it too"); `stress_pledges.py` ("a guest who isn't going can still view all 75") |
| PHO-E14 | Going guest marked as not there | Can't add | `rls_check.py` ("a no-show can't add photos") |
| PHO-E15 | Some photos upload, some fail | Added ones show; Try again for the failed ones only, capped by room left | none |
| PHO-E16 | Leaving mid-upload | Continues while the app is open; closing a web tab can leave a file with no photo row | none |
| PHO-E17 | Access lost after the album loaded | The next refetch is refused and the album clears to PHO-E1; a network error keeps it. Signed links already made work up to an hour | `rls_check.py` ("a removed guest loses access to the album") for the database; `useAlbum.test.tsx` for the app |
| PHO-E18 | Going guest who added photos later declines or is removed | Their photos stay; only the host can delete them in the app | none |
| PHO-E19 | Viewer open while photos are added or deleted | Stays on the same photo; nearest one if deleted; closes when empty | none |
| PHO-E20 | Save with a missing or expired link | "Could not save" | none |
| PHO-E21 | File removal fails after `delete_photo` | Photo gone; files may stay | none |
| PHO-E22 | Album not yet open ("Opens …") | Unreachable today: `opens_at` is when the event was made | Not applicable |
| PHO-E23 | Guest views someone else\'s photo | No More button; only the uploader or host can delete | `tests/components/media/album.test.tsx` |
| PHO-E24 | The host removes someone from photos (#562) | No rows, files, album in the Photos tab, adding, deleting or "photos added" notes. Their photos stay and the host can delete them. The host can let them back | `rls_check.py` ("removed from photos: no photo rows", "…can't delete what they added", "let back into photos: sees the album again") |
| PHO-H9 | Save all | Every photo saved in turn | `tests/components/media/album.test.tsx` |
| PHO-H10 | Pull the photo down in the viewer | A short pull settles back, a long one closes | `tests/components/media/album.test.tsx` (the threshold only) |
| PHO-H11 | Albums after hiding someone or reporting a photo | Their thumbnails, or that one, are skipped; the count stays | `rls_check.py` ("a hidden person's thumbnails are gone", "a reported photo's thumbnail is gone") |
