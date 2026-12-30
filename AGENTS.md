# PoE 2 profit tracker: shared notes

Claude and ChatGPT both work on this repo. Read this file before changing anything, and update it when you finish.

## Working together

1. Pull the latest `main` before you start. The other assistant may have changed it.
2. Only one assistant edits at a time. Everything is in one file, so parallel edits will clash.
3. Never force push or overwrite newer work with an older copy of `index.html`.
4. Test in a browser before pushing, then check the live site. GitHub Pages can take a minute or two to publish.
5. Push finished changes to `main`. The site is served from it.
6. Add a line to the change log below.

This repo is public. Do not commit trade history, backups or personal details.

## What it is

A page for tracking profit from corrupting Path of Exile 2 uniques with Vaal Orbs.

- Live site: https://gwoodm8.github.io/POE2-Profit-tracker/
- All HTML, CSS, JavaScript and item icons are in `index.html`. There is no build step and there are no dependencies.
- Trades are saved only in the user's browser, in `localStorage` under `poe2-profit-tracker-v1`. Export and import use the same JSON.

## Saved data: do not break it

Changing the storage key or renaming fields would lose the user's trades. Old saves and backups must keep loading.

- Top level: `cr`, `vr`, `ar`, `wr` (chaos, Vaals, scraps and whetstones per div) and `rows`.
- Required on each row, listed in `fields`: `item`, `raw`, `buy`, `bc`, `price`, `sc`, `vaals`, `cr`, `vr`, `note`, `batch`, `outcome`, `status`.
- Optional on each row: `base` (sockets before corrupting), `before` (item text before corrupting), `q` (scraps or whetstones used), `qr` (their rate per div).
- Import rejects a backup if a row is missing anything in `fields`. Keep new row data optional and handle older saves in `upgrade()`.
- Each trade keeps the rates it was saved with. New rates apply only to new trades.

## How it behaves

**Corruption detection** (`detect`, `readMods`), checked in this order:

1. A corruption modifier in the text means Added modifier.
2. More sockets than before means Extra socket.
3. If the uncorrupted text was saved, compare rolls: Stat reroll or No change.
4. Without the uncorrupted text, a roll outside its printed range means Stat reroll. Otherwise it is Reroll or no change.

**Starting sockets** (`usualSockets`): Hammer of Faith 3, Chernobog's Pillar 2, Hallowed Monarch 1. The user can change this per trade. An uncorrupted paste overrides it.

**Pasting:** a pasted item replaces the text already in the box. `splitCopies` separates two copies that end up together and repairs old saves that contain both.

**Quality:** scraps are for armour and whetstones for martial weapons. The count assumes 1% quality per use, so 20 uses from 0%. This comes from community guides that disagree on the details. Lower item levels may need fewer. A number typed by the user is kept.

**Listing price:** read from notes such as `~b/o 6 divine` or `~price 39 chaos`. It never replaces the price of a sold item.

**Filters:** the status, item and search filters stay as they were after adding or editing a trade.

**Sorting** (`sortValue`, `compareTrades`): each column heading except Action sorts the trades. Select it again to switch between ascending and descending. Prices compare in div at each trade's saved rate. Held items stay last when sorting by list or sale price or by P&L. The order is a view only: saved rows are never reordered, and a reload restores the saved order.

**Icons** (`art`, `itemIcon`): stored as data URLs. There is art for Hammer of Faith, Chernobog's Pillar, Hallowed Monarch and Headhunter. Other items use a simple outline for their class.

## Windows overlay

`overlay/` is an Electron app that runs this same page and adds three in-game key binds. F6 saves the hovered item before corrupting. F7 matches a corrupted item to a saved one and asks before recording the result. F8 opens a price check. The user can change all three keys.

- `bridge.js` runs inside `index.html` and calls its functions directly, so both share one trade list. It uses `db`, `editing`, `parse`, `readMods`, `sameItem`, `detect`, `detected`, `baseOf`, `qualityOf`, `qualityKind`, `qualityWords`, `listingFromText`, `itemIcon`, `cost`, `fmt`, `persist` and the element ids `editor` and `ledger`. If you rename or change one, update `bridge.js` too.
- `main.js` handles windows and key binds. `native.js` holds the only Windows calls. Each key press sends one Ctrl+C to the game and nothing else. Do not add clicks, mouse movement, several game actions per key or memory reading, because those risk breaking the game's rules.
- The keys are active only while a window titled `Path of Exile 2` is in front.
- F8 checks a price. `trade.js` turns the copied text into a filled-in search. The overlay loads the official trade page with it in a side panel, or in the browser if the user chooses that. `trade.css` restyles that page into a short price list. It must stay styling only: do not call `/api/trade2/` directly, because GGG's developer page does not allow use of its undocumented website APIs, and do not extract prices from the page.
- If the trade site changes its layout, `trade.css` stops matching and the page appears unstyled. Update the class names there and the sample page in `test/e2e.js`.
- The market price for uncorrupted uniques comes from poe.ninja's documented economy feed. poe.ninja asks desktop apps not to call it from users' PCs, so the `Prices` workflow runs `tools/prices.mjs` hourly and replaces the single file on the `prices` branch. The app reads that file.
- `stats.json` maps stat text to trade site ids. It comes from Exiled Exchange 2 (MIT, see `THIRD-PARTY.txt`). After a game patch, rebuild it with `make-stats.py`. Some stats have separate local and global ids, so the search accepts either.
- The league is a setting. Update the default in `main.js` when a new league starts.
- The app has its own saved trades, separate from the website. The user moves them with Export and Import backup. Keep the `tracker://app/` address, or the app's trades are lost.
- The app contains a copy of `index.html` from when it was built. Every push to `main` that changes `index.html` or `overlay/` builds a new version. If the Windows tests pass, it is published as a GitHub release and the app's update button offers it. Do not delete the newest release or change the app id, or updates stop working.
- `updater.js` runs the update button that `bridge.js` adds beside Exchange rates. It never downloads or restarts without a click. The workflow sets version numbers, so leave the one in `package.json` alone.
- To test, run `npm ci` and `npm test` in `overlay/`. The `Overlay` GitHub workflow runs the same test on Windows, builds the installer, and checks that an older install can update with its trades kept.

## Default rates per div

Set 29 December 2026. The user can change them under Exchange rates.

| Currency | Per div |
|---|---|
| Chaos Orb | 23.65 |
| Vaal Orb | 82 |
| Armourer's Scrap | 124 |
| Blacksmith's Whetstone | 147 |

## Website rules

Apply the user's Website Design & Anti-AI-Cliché Rule Book to tracker changes.

### Layout and copy

- Keep the page title direct and **Add item** visible at the top. Give each view one primary action with a specific verb. Prefer concise top navigation. Skip welcome banners, heavy sidebars, duplicate status labels and repeated summaries.
- Align totals, filters and trade rows to shared columns. Group related values with whitespace and 1px hairlines. Avoid boxing short labels, repeated cards, three-icon card grids and coloured left borders.
- Use semantic HTML for prices, currencies, status and other essential information. Write explanations in complete sentences. Avoid slogans, punchy fragments and filler such as “quiet” or “real”. Use actual data, distinguish projections from sales and never invent figures, ratings or testimonials.
- Use descriptive headings. Reserve numbering for ordered steps. Skip decorative dots, eyebrow labels that repeat the heading, headline pills, isolated italic words, button arrows, sparkles, pulsing status dots, blurry glows and other decorative filler.

### Colour, type and spacing

- Keep two harmonious bases and one accent. Aim for 60% background, 30% content and surfaces, 10% primary action and key highlights. Keep the dark background (`#0C1016`) and near-white ink (`#F4F6F9`). Avoid cream backgrounds and decorative accent borders or gradients.
- Measure WCAG contrast, including hover and focus states. Require at least 4.5:1 for normal text and button labels, 3:1 for large text and essential UI boundaries. Aim for 7:1 for body text.
- Use a single type scale, tight heading tracking and size or weight for hierarchy. Keep prose at 55–75 characters per line where space permits. Use tabular numerals for amounts and rates. Avoid the Instrument font.
- Use the 8px spacing scale (4, 8, 16, 24, 32, 48, 64, 96, 128px). Balance vertical margins and align rounded forms and asymmetric icons by eye. Keep filled active icons slightly narrower than outlines. For a wordmark, size its companion icon at twice the cap height with half an icon width of space.

### Interaction and browser checks

- Keep item icons useful and the in-game hover preview readable. Make details accessible by keyboard and touch too. Support full keyboard navigation with a high-contrast 2px `:focus-visible` ring offset by 3px.
- Show content immediately. Animate only user-initiated state changes, without scroll fades, bounce or blocked input. Use 180ms for feedback and 280ms for panels with `cubic-bezier(.16,1,.3,1)`. Press colour changes instantly. If scaling a pressed button, use 0.98 and never below 0.97.
- Keep first paint fast. Avoid unused scripts and font layout shifts. Use system fonts or self-host and preload required subsets.
- Before shipping UI changes, check the rules above in a browser at **375px and 1440px**. Check keyboard focus, item previews, readable figures, contrast and controls. Confirm no horizontal page scroll, broken images, layout shifts or console errors.

## Known gaps

- Trades saved before quality costs were added have none unless the user enters them.

## Change log

Newest first.

- 2026-12-30, Claude: price checks now show the trade results and a poe.ninja price inside the overlay.
- 2026-12-30, Claude: added an update button to the Windows app and automatic releases for it.
- 2026-12-30, Claude: added a price check key that opens a filled-in search on the official trade page.
- 2026-12-30, Claude: added the Windows overlay in `overlay/` with key binds for buying and recording Vaal Orb results.
- 2026-12-29, Claude: added ascending and descending sorting to the column headings.
- 2026-12-29, ChatGPT: documented the website design, accessibility and browser checks in AGENTS.md.
- 2026-12-29, Claude: added these notes.
- 2026-12-29, Claude: fixed missed extra sockets when the new item text was pasted beside the old text.
- 2026-12-29, Claude: added scrap and whetstone costs.
- 2026-12-29, Claude: added the Hallowed Monarch icon and corruption detection from item text.
- Before 2026-12-29, ChatGPT: built the tracker, hover previews, icons, listing price detection and saved filters.
