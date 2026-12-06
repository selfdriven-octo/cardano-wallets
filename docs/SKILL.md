---
name: cardano-wallets-website
description: Build and maintain cardanowallets.io (v3 "a wallet full of wallets" look, zero-dependency page, JSON-driven wallet list). Read before editing docs/index.html, the 2182.* stylesheet or script, or data/cardano-wallets*.json.
---

# cardanowallets.io v3

Repo: github.com/selfdriven-octo/cardano-wallets. GitHub Pages serves `docs/` (CNAME www.cardanowallets.io).

## The idea

The page is a card holder. A stitched Cardano-blue pocket holds the headline, with the wallets fanned out of it as cards. Every wallet in the list is a card in its own brand colour, with the address its link goes to set like a card number. The safety rules sit on hazard yellow with tape stripes. A second stitched blue panel (About) closes the page.

## Files

| Path | Purpose |
|---|---|
| `docs/index.html` | Page shell and all static copy (Protect yourself, About, credits, the shell of the wallet assets panel). |
| `docs/css/2182.style-3.2.2.css` | All styling. Tokens in `:root`, then layout top to bottom. No framework. |
| `docs/js/2182.cardano.wallets-3.2.2.js` | Fetch, search, filters, the fan of cards, card colours, the wallet assets panel, news, theme toggle. No libraries. |
| `docs/fonts/atkinson-hyperlegible-{next,mono}-var.woff2` | Self-hosted variable fonts, latin subset, with their OFL texts alongside. |
| `docs/images/svg/*.icon.svg` | Wallet icons, named by `images.icon` in the data. `blank.icon.svg` is the fallback. |
| `docs/classic.html` | The previous Landkit page (noindex), kept for reference and rollback. |
| `data/cardano-wallets.json`, `data/cardano-wallets-news.json` | Source of truth, CC0. Read at runtime from raw.githubusercontent.com (`main`), so a data PR goes live without touching `docs/`. |

Only `classic.html` still uses `docs/css/landkit*`, `entityos*`, `mapbox-gl*`, `2182.style-2.0.0.css`, `2032.style-1.0.0.css`, every script in `docs/js/` other than the 3.2.2 one, and `docs/fonts/HKGroteskPro*` / `Feather.ttf`. Delete them together with `classic.html` when it is no longer wanted. An earlier 3.x stylesheet or script is superseded and nothing loads it; delete it once the newer one is live.

Local preview: `cd docs && python3 -m http.server 8000`.

## Critical rules

- Everything from the JSON goes through `esc()` before `innerHTML`, and every URL through `safeUrl()` (http/https only). The data is edited by pull request; treat it as untrusted.
- The address on a card is computed from the wallet's `url` (hostname, `www.` dropped). Never hand-write it.
- The list does not endorse. No "verified", "recommended" or "safe" wording, no ranking. The list keeps the data's order; the fan of cards is shuffled on every visit so no wallet owns the front.
- Lettering on a card is white only where white reaches 4.5:1 on the card colour; everywhere else it is the dark ink. `inkFor()` does this for flat colours; a gradient in `CARDS` must state `ink` itself.
- The icon tile stays white in both themes. The icons are a mix of transparent and opaque SVGs (Ledger is black on transparent), so a coloured tile hides some of them.
- The wallet button (`.ask`, a small wallet in a circle) sits in the card's bottom right corner, opposite the arrow, in the card's own lettering colour. On hover it fills with that colour and draws the icon in `--card-ink-on`, the other ink, which `cardVars()` sets beside `--card-ink`. Never use `var(--card)` as a colour: it can be a gradient, which voids the declaration (3.2.1 did, and the icon vanished into the fill on gradient cards). The whole card is a link, so the button is positioned above it (`z-index: 1`); `.face-ask` on the card keeps the address clear of the button. On phone banners its tap target grows every way but up, so it never covers the arrow.
- Yellow means caution or "selected": the Protect yourself band, the count sticker, ticked filters, the Beta flag, a card picked from the fan. Green means installed in this browser. Do not use either as decoration.
- The page asks a wallet for something only when the wallet button on its card is pressed, and then only `enable()`, `getNetworkId()` and `getBalance()`. Never addresses, UTXOs, signing or submitting. Nothing read from a wallet is stored or sent anywhere, and closing the panel clears it from the page. Do not add a token-registry lookup for names or decimals: that would send the visitor's holdings to a third party.
- CSS and JS are cache-busted by file name. When either changes, bump the version in the name and update the reference in `index.html`.
- Copy in Protect yourself and About is carried over from v1 word for word, apart from two typo fixes. The credits still say "Version 1.0.0" and About still says a "full look-and-feel creative update" is to come: both are the owner's call.

## Data to page

Wallet fields rendered or filtered on: `name`, `caption`, `url`, `images.icon`, `description[]`, `statuses[]`, `user-experiences[]`, `networks[]`. `summary` and the schema attributes (`ui-sizes`, `user-agents`, `standards` and so on) are not rendered yet.

| In the data | On the page |
|---|---|
| `description` line starting `!!` | Amber note under the card (the `!!` is dropped) |
| `statuses` includes `testing` | "Beta" flag on the card; hidden unless "Include beta wallets" is ticked |
| `user-experiences` includes `keep-it-simple` | Shown by "Keep it simple, I'm new to Cardano!" |
| `user-experiences` includes `dgov` | Shown by "dGov compatible" |
| `networks` includes `midnight` | Shown by "Supports Midnight"; ticking it also shows a line saying what that means |
| `window.cardano[name]` exists | "Installed in this browser" flag |
| `window.cardano[name].enable` is a function | A wallet button in the card's bottom right corner, which opens the wallet assets panel |

- Search is a case-insensitive substring match on `name`, `caption` and the `description` lines.
- Installed-wallet detection only reads `window.cardano`; it never calls `enable()` (only the wallet button does, see below). Aliases: `eternl` also matches `ccvault`, `typhon` also matches `typhoncip30`. It runs on every render and once more 2 seconds after load, because extensions can inject late.
- When a search matches only beta wallets, the empty state says so and offers "Include beta wallets".
- With no search text and no narrowing filter ticked, the list ends on a dashed "Your wallet here" slot that links to `cardano-wallets.json` on GitHub.
- `networks: ["midnight"]` means the wallet has its own Midnight wallet on Midnight mainnet: Midnight addresses, DUST and shielded transactions. Holding NIGHT as a Cardano native token does not count, because any wallet that shows Cardano tokens does that. A wallet marked this way also gets a plain `description` line ("Midnight Network (Browser Extension)"), which is what appears under its card and what search matches; the page adds no flag of its own.
- News: `date` is `DDMMMYYYY` (`24APR2024`) and is shown as `24 Apr 2024`; `type: youtube` adds a "Video" label; entries with the same date, url and description are shown once.

## What is in a wallet

The wallet button in the bottom right corner of an installed wallet's card opens `<dialog id="wallet-assets">`: the wallet's own card across the top (same `--card` colours as its list card), then a slip listing what it holds.

- `openAssets(name)` fills the head and shows the dialog; `askAssets()` calls the wallet's `enable()`, then `getNetworkId()` and `getBalance()`; `showAssets()` renders. `providerOf()` finds the entry point with the same aliases as installed detection, and is always called as a method so the wallet keeps its `this`.
- The balance arrives as CBOR hex. `decodeCbor()` is a small reader written for it: integers as `BigInt` (lovelace passes 2^53), byte strings, arrays, maps, tags, definite and indefinite lengths. It throws on anything else, on input that runs short, and on counts larger than the bytes left. The script uses `BigInt()` calls, never `10n` literals, so older browsers still parse the file.
- ADA is lovelace divided by a million, shown with at least two decimals. `getBalance()` does not include unwithdrawn staking rewards, and the panel says so.
- Token names are shown as text only when every byte is printable ASCII; otherwise the bytes are shown as hex. That stops look-alike and invisible characters passing one token off as another. A CIP-67 label (`000643b0`, `000de140`, `0014df10`, `001bc280`) in front of the name is dropped. The short policy ID under each name carries the full ID in its `title`.
- Token amounts are the on-chain quantities with no decimals applied (1 NIGHT shows as 1,000,000), because decimals live in off-chain registries. The panel says so.
- The list shows the first 250 tokens, text names A to Z and then hex names, and says how many it left out.
- States: asking (the wallet shows its own prompt), did not connect (declined or closed), answered but unreadable, not answering. The last three offer "Ask again".
- Each request carries a ticket. Closing the dialog (button, Esc, or a click on the backdrop) bumps the ticket, so a late answer is dropped, empties the panel and puts focus back on the button.
- Tested on 2026-12-06 against simulated wallets only (well-formed, ADA-only, testnet, declined, never answering, malformed and hostile answers). Try it with a real extension after any change to this code.

## Card colours

`CARDS` in the script maps a wallet `name` to `{ card, glow?, ink? }`: `card` is a colour or gradient, `glow` a flat colour for the shadow (needed with a gradient), `ink` is `'light'` or `'dark'`. The values were sampled from each wallet's own icon on 2026-11-28.

A wallet with no entry still gets a colour: when its icon loads, `sampleIcon()` draws it to a 32px canvas, buckets the pixels coarsely, weights them by saturation, ignores white and transparent ones, and takes the strongest bucket. So a new wallet added by data PR needs no code change; add a `CARDS` entry only to override what the sampler picks (gradients, or a brand colour the icon does not show). A wallet with no icon keeps the pocket blue.

## The fan of cards

- `#wallet-deck` holds one `.slot` per wallet, in an order shuffled per visit. A slot with `.is-in` shares the row equally with the others (`flex-grow: 1`); without it the slot has no width and its card sinks below the deck's bottom edge, where `clip-path` hides it.
- `layoutDeck()` puts the wallets currently showing into the fan, as many as fit (`--slot` is the room one card needs: 48px, 38px on phones), then sets each card's tilt `--r`, drop `--y` and deal order `--j`. It runs on every render and on resize, so the fan follows search and filters.
- First render deals the cards with a staggered delay; `.is-dealt` is added after 1.6s to remove the delay for later changes.
- The fan is a picture of the list, so it is `aria-hidden` and its links have `tabindex="-1"`. Clicking a card goes to `#wallet-<name>`; the matching list card gets a yellow outline through `:target`.
- The sticker on the pocket and the count in the toolbar show the same number: wallets currently in the list.

## Links into the page

- `/#search-text:lace` fills the search box.
- `/#experience:keep-it-simple` and `/#experience:dgov` tick the matching filter. (v2 parsed these but never applied them.)
- `/#network:midnight` ticks "Supports Midnight".
- `/#wallet-lace` scrolls to one wallet's card once the list has loaded.
- A path ending `/next` reads `data/cardano-wallets-next.json`. That file does not exist yet, and Pages needs a `docs/next.html` copy of the page to serve the path.
- `window.cardanoWalletsData = { wallets: {...}, news: {...} }`, set before the script runs, is used instead of fetching. It exists for offline previews and would also carry an embedded snapshot if one is wanted later.

## Design system

Type: Atkinson Hyperlegible Next for everything, Atkinson Hyperlegible Mono for addresses and dates. It was chosen because its characters are drawn to be told apart (`I`, `l`, `1`, `0`, `O`), which is the point of showing the address on every card: scam links typically change one character.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--ground` | `#f4f6fb` | `#050916` | Page |
| `--surface` | `#ffffff` | `#0c1330` | Inputs, chips |
| `--ink` / `--ink-2` | `#070b22` / `#47537a` | `#eef1ff` / `#a9b3d6` | Text / secondary text |
| `--blue` | `#0033ad` | `#9db8ff` | Links, dates, focus |
| `--pocket` | `#0033ad` | `#0b3cc4` | The two stitched panels (Cardano blue) |
| `--stitch` | white 42% | white 42% | Dashed stitching on the panels |
| `--yellow` | `#ffd21f` | `#ffd21f` | Hazard band, sticker, ticked filters |
| `--hazard-ink` | `#070b22` | `#070b22` | Text and tape stripes on yellow |
| `--card-edge` | ink 10% | white 16% | Hairline round cards (keeps black cards visible in dark mode) |
| `--ok` / `--warn` | `#0a7650` / `#855000` | `#63d6a6` / `#ffcf70` | Installed flag / `!!` notes |

- Light is the designed default. Dark follows the device; the header button overrides it and stores the choice in `localStorage["cardano-wallets-theme"]`. The dark tokens appear twice in the CSS (media query and `[data-theme="dark"]`): change both.
- The Cardano logo is the official PNG; dark mode turns it white with a CSS filter. Do not redraw it.
- A card is 1.62:1 with a 1.25rem radius, a soft sheen across its top-left corner and a shadow in its own colour (`--card-glow`). Below 48rem it becomes a banner: icon, then name over address.
- Motion: the deal on load, cards sinking and re-spacing as filters change, a card lifting out of the fan on hover, a list card leaning on hover (odd cards left, even cards right). All of it is off under `prefers-reduced-motion`.
- Toolbar: search and count on the first row, the four filters on the second, at every width (four long labels never fit beside the search). Breakpoints: below 68rem the filter labels switch to their short forms ("Keep it simple!", "dGov", "Midnight", "Show beta"); below 48rem cards become banners, news rows stack and the filter row scrolls sideways. Both label forms live in `index.html`. A fifth filter will need the 68rem figure measured again.

## Gotchas

- The script redirects http to https except on `localhost`, `127.0.0.1` and `file:`. `classic.html` loads the old script, which always redirects, so it cannot be opened over plain http locally.
- Do not remove the `clip-path` on `.deck`. Without it sunk cards show beside and below the pocket on tablets and phones, where the pocket is shorter than a card.
- Do not animate list changes with the View Transitions API. While a transition runs the page ignores clicks, and a second filter ticked quickly after the first was lost in testing.
- In the fan, each card overlaps the one before it, so only the left strip of a card is visible and clickable until it is lifted. The icon sits top-left for that reason.
- The fan loads every icon up front, including the heavy ones (tangem 216 KB, daedalus 177 KB, eternl 86 KB). Run them through svgo if page weight matters.
- Five wallets have black icons (Keystone, Ledger, Tangem, Trezor, Vespr), so five cards are black. That is their branding, not a missing colour.
- Poki and Mantium were removed from the data on 2026-11-28: getpoki.com had lapsed to a parked domain for sale, and Mantium's App Store listing was gone. Their icons and `CARDS` entries remain, unused. Re-check every listed link from time to time: a lapsed domain is a phishing risk on a site that tells people to trust its links.
- Midnight support was checked on 2026-12-04 against midnight.network (FAQ, ecosystem catalog, community wallet docs) and each wallet's own pages. Marked: Lace (Chrome and Edge extension; its mobile apps have no Midnight wallet) and GeroWallet (extension, mainnet since 2.7.0 on 2026-08-19, needs 2.8 or later since Midnight's ledger 9 upgrade on 2026-11-06). Not marked: NuFi, Vespr, Begin and Keystone are Midnight partners in the catalog, but none shows a live Midnight wallet on its own site (NuFi said "soon" in July 2026); Eternl, Typhon, Tangem, Trezor, Ledger and Brave only handle NIGHT as a token or handled the Glacier Drop claim. Midnight's FAQ says hardware wallets are not supported on Midnight yet. Re-check when any of these ships.
- Keystone's `url` has a leading space in the data; `safeUrl()` trims it.
- `data/cardano-wallets-news.json` has one duplicated entry (Begin Wallet Overview, 24MAR2024). The page hides the repeat; the data still has it.
- v1 mixed `selfdriven-foundation` and `selfdriven-octo` in its GitHub links. v3 uses `selfdriven-octo` throughout; both cloned to the same commit on 2026-11-28.
- The credits read "A Cardano Community Project / Supported by the selfdriven Foundation / A companion of dSociety.io", with no logo. The Catalyst proposal button was removed on the owner's instruction, so the "see Catalyst Proposal" at the end of About's first column no longer has a link on the page.
- The hidden v1 "Connect" card (CIP-30 balance viewer in `2182.cardano.wallets.util-2.0.0.js`) and the hidden Google Form link are not in v3. Both still exist in `classic.html`.
