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

**Icons** (`art`, `itemIcon`): stored as data URLs. There is art for Hammer of Faith, Chernobog's Pillar, Hallowed Monarch and Headhunter. Other items use a simple outline for their class.

## Default rates per div

Set 29 December 2026. The user can change them under Exchange rates.

| Currency | Per div |
|---|---|
| Chaos Orb | 23.65 |
| Vaal Orb | 82 |
| Armourer's Scrap | 124 |
| Blacksmith's Whetstone | 147 |

## Known gaps

- Trades saved before quality costs were added have none unless the user enters them.
- The user gave ChatGPT a file of rules for this site. Claude has not seen it. ChatGPT: add the ones that apply here.

## Change log

Newest first.

- 2026-12-29, Claude: added these notes.
- 2026-12-29, Claude: fixed missed extra sockets when the new item text was pasted beside the old text.
- 2026-12-29, Claude: added scrap and whetstone costs.
- 2026-12-29, Claude: added the Hallowed Monarch icon and corruption detection from item text.
- Before 2026-12-29, ChatGPT: built the tracker, hover previews, icons, listing price detection and saved filters.
