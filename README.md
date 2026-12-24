# Sudowars

Sudoku as a progressive web app: alone, together, or against each other. There is no game server; players connect directly over WebRTC.

Sudowars is local-first: games, settings and best times stay in your browser, and nothing is stored on a server. Only multiplayer uses servers, to connect the players with each other (see [Connections](#connections)). A match is saved on the devices of the people playing it.

## Run it

```bash
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` writes a static site to `dist/`. It uses relative paths, so any static host or subfolder works. Installing and offline use need HTTPS (or localhost).

### On your phone

```bash
npm run lan
```

This builds the app and serves it to your local network; open the printed `Network` address on your phone. Invites created at `localhost` use that address too. Over plain HTTP you can play solo, PeerJS and No broker. Installing, offline use, keeping the screen on, and the Nostr, MQTT and BitTorrent connections need HTTPS.

### Deployment

Every push to `main` is tested, built and uploaded to [sudowars.mhoff.net](https://sudowars.mhoff.net) by [GitHub Actions](.github/workflows/deploy.yml). The repository needs an environment named `prod` with the secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY` and `DEPLOY_TARGET`.

## Puzzles

| Shape | Sizes |
| --- | --- |
| Classic | 4, 6, 8, 9, 10, 12, 16 |
| Jigsaw (random irregular regions) | 5, 6, 7, 8, 9 |
| Diagonal | 6, 9 |
| Windoku | 9 |
| Twin, Samurai (overlapping grids) | 9 |

Every puzzle has exactly one solution. Difficulty is measured by the techniques needed, not by the number of clues:

| Difficulty | Needs |
| --- | --- |
| Easy, Medium | Singles only; Medium has fewer clues |
| Hard | Locked candidates, pairs or triples |
| Expert | X-wing, skyscraper, kite or XY-wing |
| Extreme | More than all of the above |

The generator caps its attempts, so now and then a puzzle comes out one level easier than asked. Small boards offer only the levels they can reach.

## Symbols

Each puzzle can show Christmas ornaments or Warcraft III / DotA heroes instead of digits: choose **Symbols** when starting one. In a room the host chooses, and everyone sees the same.

## Sharing a puzzle type

The address of the start page holds the selected shape, size, difficulty and symbols, for example `#/?shape=jigsaw&size=9&difficulty=hard&symbols=dota`. **Share** sends this link. It opens with the same selection; each player then gets a newly generated puzzle of that type.

## Themes

Themes are named after their background and highlight colour; choose one under **Settings → Appearance**. Automatic follows the device. Adding `?theme=black-pink` to the address (`auto`, `light`, `dark`, `black-blue` or `black-pink`) uses that theme for this visit without changing the saved one: `https://sudowars.mhoff.net/?theme=black-pink`.

## Languages

English and German. The app follows the browser's language list, which normally mirrors the device, and falls back to English. **Settings → Language** overrides this and is remembered on the device. Everyone in a room sees their own language.

The texts are in `src/i18n`, one file per language. To add one, translate `en.tsx` and list it in `LANGUAGES` in `index.ts`; the type checker reports anything missing.

## Match modes

- **Together**: one shared board with shared notes and visible cursors.
- **Race**: same puzzle, private boards. The first full, correct board wins.
- **Conquest**: a correct digit claims the cell and reveals it to everyone. Wrong digits can cost points and lock you out for a few seconds. Most points wins.

Any player can pause a match. The clock stops and the board is hidden for everyone until someone resumes it. Leaving the match in any way offers to pause as well.

The host's device orders all moves, so a contested cell goes to exactly one player. Players who switch apps, reload or lose their connection are reconnected to their seat. After closing the tab, **Return** on the start page leads back.

The host's match is saved on their device, so it survives a reload or a closed tab too; the others wait and reconnect once the host is back. A room can be returned to for 12 hours, or until the host closes it. With **No broker**, returning guests need a new invite from the button at the top of the match.

Competitors do not receive the solution, but the host's device holds it and any puzzle can be fed to a solver. Play with people you trust.

## Connections

Choose under **Multiplayer**; server addresses are under **Settings**. Invite links carry both, so guests need no setup.

| Type | What it uses | Configurable |
| --- | --- | --- |
| PeerJS | PeerJS server | Server address |
| Nostr, MQTT, BitTorrent | Public relays, brokers or trackers | Address list |
| No broker | Codes swapped by QR or chat | – |
| This browser | Two windows on one device | – |

Brokers only introduce the devices; moves then travel directly between them. STUN and TURN servers are configurable. Without a TURN server, some strict mobile or company networks cannot connect.

`npm run broker` starts your own PeerJS server at `http://localhost:9000/sudowars`. When the app is served over HTTPS, brokers must use `https://` or `wss://` too.

### Bluetooth

Browsers cannot connect to each other over Bluetooth: Web Bluetooth lets a page talk to a peripheral but never act as one. What works today is Bluetooth tethering (or a phone hotspot) plus **No broker**, with no internet needed. A native wrapper could add real Bluetooth by implementing the `Broker` interface in `src/net/link.ts`.

## Code

- `src/engine`: board shapes, solver, technique grading, generator (runs in a worker)
- `src/game`: board state, undo, storage, settings
- `src/net`: connection types behind one `Link` interface
- `src/match`: protocol, authoritative host, client
- `src/i18n`: texts in all languages
- `src/ui`: Preact interface; the symbol styles are in `src/ui/styles`

To add a shape, describe it in `src/engine/variants.ts` and name it in `src/i18n`. Solver, generator, hints and drawing work from the list of houses and need no changes.

## Use of AI

This app was fully generated using AI, including its code, tests, graphics and documentation.

## Credits

The hero symbols show characters from Warcraft III by Blizzard Entertainment and from DotA and Dota 2 by Valve. They were modelled for this app and use no artwork from the games; `npm run dota` renders them from the shapes in `scripts/dota`. The characters and names belong to their owners and are not covered by this project's license. Sudowars is an unofficial fan project and is not affiliated with or endorsed by Blizzard or Valve.

## License

[MIT](LICENSE). The licenses of all bundled packages are collected at build time and shown in the app under **Settings → Third-party licenses**.
