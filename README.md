# Smart Slide Link — a BigBlueButton plugin

## Description

Turns links written on a presentation slide into buttons on the presentation toolbar. When
the presenter shows a slide whose text contains the `BBB` marker followed by a links JSON,
the plugin adds a toolbar button per link; clicking it opens the link in a new tab. The
buttons change with the slide and disappear on slides without links.

Write the links anywhere on the slide (the JSON may wrap over several lines):

```
BBB{"links": [
  {"url": "https://example.com/docs", "label": "Open docs"},
  {"url": "https://example.org", "label": "Visit site"}
]}
```

- Only `http:` and `https:` urls become buttons; anything else (`javascript:`, `data:`,
  relative paths…) is ignored, and so are urls with a user name or password in them
  (`https://user@host/`) or longer than 2048 characters.
- Each button shows the link's label followed by the site it opens, e.g. `Open docs ↗
  example.com`. Slide text can hold links the presenter cannot see on the slide, so the
  destination is visible before clicking, except for links to trusted sites (see below).
  The button text is kept to 48 characters: a long site name is shortened from the left
  (`…ify-1234567890.evil.example`), so the domain it belongs to stays visible, and the
  label gets the room left. The button's tooltip shows the whole label and the url, e.g.
  `Open docs — open https://example.com/docs in a new tab`, with the url cut short past 200
  characters (never inside the scheme and host) and wrapped after `/ ? & =`.
- Links to a trusted site show their label and the `↗`, without the site. By default
  the trusted sites are `bigbluebutton.com`, `bigbluebutton.org` and `blindsidenetworks.com`
  and their subdomains; the `trustedHostnames` setting changes the list (see below). The
  tooltip of a toolbar button or of a link in the window still shows the full url, but the
  entries in the presentation's options menu (presentation fullscreen) have no tooltip, so a
  trusted link listed there shows no destination.
- A slide shows at most 10 links. Up to 2 are toolbar buttons, as long as their texts add up
  to at most 80 characters (the first link is always a button). A `+N` button ends the
  toolbar and opens a small window, above it, that lists the others in the same form and
  order; the window closes with Escape, Tab, a click outside it, a click on a link, a slide
  change or a resize of the page. A long label is cut short in the window, never the `↗` and
  the site after it. In presentation fullscreen
  the window would be hidden behind the presentation, so there the `+N` button is not shown
  and the other links are listed in the presentation options menu instead. This keeps the
  slide controls on screen in a 1280px wide window with the chat panel open; in narrower
  windows two long buttons can still push them off screen.
- Labels longer than 40 characters are cut short. Invisible, control and text-direction
  characters are removed from labels, and so are arrows and dashes, so a label cannot
  imitate the `↗ site` part of the button or the `— open url` part of its tooltip.
- Links open with `noopener,noreferrer`, so the opened page has no access to the meeting.
- Only the presenter's client reads the slide text, so only the presenter sees the buttons
  and the window.
- Slide text is read the way BigBlueButton extracts it (pdftotext), so the JSON must use
  plain straight quotes (`"`). Office apps that auto-replace them with typographic quotes
  (`“ ”`) produce text the plugin cannot parse.

## Compatibility

This branch (`v0.1.x`) targets **BigBlueButton 4.0** (tested against 4.0.2, which bundles
`bigbluebutton-html-plugin-sdk@1.0.0-beta.3`). For BigBlueButton 3.x use the `v0.0.x` branch.

Building requires Node.js >= 24.15 (see `.nvmrc`) and npm >= 11.

## Building the Plugin

To build the plugin for production use, follow these steps:

```bash
cd $HOME/src/bbb-plugin-smart-slide-link
npm ci
npm run build-bundle
```

The above command will generate the `dist` folder, containing the bundled JavaScript file
named `BbbPluginSmartSlideLink.js`, the `manifest.json` and the `locales/` folder. Host them
together on any HTTPS server.

If you install the Plugin separated to the manifest, remember to change the
`javascriptEntrypointUrl` in the `manifest.json` to the correct endpoint.

To use the plugin in BigBlueButton, send this parameter along in create call:

```
pluginManifests=[{"url":"<your-domain>/path/to/manifest.json"}]
```

Or additionally, you can add this same configuration in the `.properties` file from `bbb-web`
in `/usr/share/bbb-web/WEB-INF/classes/bigbluebutton.properties`

## Settings

| Setting | Type | Default | Description |
|---|---|---|---|
| `debug` | boolean | `false` | Lowers the plugin's log level to `debug` (logs how many links each slide has and the url of each opened link). |
| `trustedHostnames` | list of hostnames | `bigbluebutton.com`, `bigbluebutton.org`, `blindsidenetworks.com` | Sites whose links show their label and `↗`, without the site. Each entry also covers its subdomains. |

```yaml
# /etc/bigbluebutton/bbb-html5.yml
public:
  plugins:
    - name: BbbPluginSmartSlideLink
      settings:
        debug: false
        trustedHostnames:
          - bigbluebutton.com
          - bigbluebutton.org
          - blindsidenetworks.com
```

About `trustedHostnames`:

- A configured list **replaces** the default one; it is not added to it. An empty list
  (`trustedHostnames: []`) trusts no site, so every button shows the site it opens.
- Entries are hostnames: `example.com` means `example.com` and every subdomain of it. An
  entry is compared with whole parts of the link's hostname, so `example.com` never matches
  `evilexample.com` or `example.com.evil.example`. Entries with a scheme, port, path,
  credentials or a wildcard (`*.example.com`) are ignored and reported in the log as a
  warning. A value that is not a list trusts no site and is logged as an error.
- Showing the site is what protects the presenter from a link whose label says one thing and
  whose url goes somewhere else. Only list sites you trust completely: a trusted site with an
  open redirect, user-hosted pages or an unused subdomain could still send the presenter
  elsewhere while the button shows only the slide author's label. A trusted link listed in
  the presentation's options menu shows no destination at all before the click, since menu
  entries have no tooltip.
- BigBlueButton reads `bbb-html5.yml` when `bbb-apps-akka` starts, and each meeting keeps the
  settings it was created with: restart `bbb-apps-akka` after a change, and it applies to the
  meetings created from then on.

## Translations

User-facing text lives in `public/locales/` (`en.json`, `pt-BR.json`); `index.json` lists the
shipped files so regional locales fall back to their language.

## Development mode

As for development mode (running this plugin from source), please, refer back to
https://github.com/bigbluebutton/bigbluebutton-html-plugin-sdk section `Running the Plugin from Source`

## Running the tests

Unit tests use [Vitest](https://vitest.dev/) and React Testing Library and live in
`tests/unit/`:

```bash
npm run test:unit            # run once
npm run test:unit:watch      # watch mode
npm run test:unit:coverage   # with coverage report in coverage/
```

End-to-end tests use [Playwright](https://playwright.dev/) against a real BigBlueButton
server (`npm test`). See [tests/README.md](tests/README.md) for setup.
