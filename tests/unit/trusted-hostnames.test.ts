import {
  describe, expect, it, vi,
} from 'vitest';
import {
  buildLinkTooltip,
  buildToolbarButtonLabel,
  extractSmartSlideLinks,
  isTrustedHostname,
  normalizeTrustedHostname,
  normalizeTrustedHostnames,
  splitToolbarLinks,
} from '../../src/components/smart-slide-link/service';
import { DEFAULT_TRUSTED_HOSTNAMES } from '../../src/components/smart-slide-link/constants';

vi.mock('bigbluebutton-html-plugin-sdk', async () => (await import('./helpers/sdk-mock')).createSdkMock());

// Links as the parser stores them: the url is the parsed, normalized href.
const link = (url: string, label = 'Label') => ({ url: new URL(url).href, label });
const trusted = normalizeTrustedHostnames(DEFAULT_TRUSTED_HOSTNAMES);

describe('normalizeTrustedHostname', () => {
  it.each([
    ['bigbluebutton.com', 'bigbluebutton.com'],
    ['*.bigbluebutton.com', 'bigbluebutton.com'],
    ['.bigbluebutton.com', 'bigbluebutton.com'],
    ['bigbluebutton.com.', 'bigbluebutton.com'],
    ['  BigBlueButton.COM  ', 'bigbluebutton.com'],
    ['bücher.example', 'xn--bcher-kva.example'],
    ['10.0.0.1', '10.0.0.1'],
  ])('reads %j as %j', (entry, expected) => {
    expect(normalizeTrustedHostname(entry)).toBe(expected);
  });

  it.each([
    ['', ''], ['spaces only', '   '], ['a number', 42], ['null', null], ['an object', { host: 'x.com' }],
    ['a url', 'https://bigbluebutton.com'], ['a path', 'bigbluebutton.com/docs'],
    ['a port', 'bigbluebutton.com:443'], ['userinfo', 'user@bigbluebutton.com'],
    ['a wildcard in the middle', 'docs.*.bigbluebutton.com'], ['a bare wildcard', '*'],
    ['an IPv6 literal', '::1'],
    ['a name the url parser rejects', 'exa%mple.com'],
    ['a forbidden host character', 'a<b.com'],
  ])('drops %s', (_case, entry) => {
    expect(normalizeTrustedHostname(entry)).toBeNull();
  });
});

describe('normalizeTrustedHostnames', () => {
  it('keeps the valid entries, normalized, and drops the others', () => {
    expect(normalizeTrustedHostnames(['*.Example.com', 7, 'https://x.y', 'blog.example.org.']))
      .toEqual(['example.com', 'blog.example.org']);
  });
});

describe('isTrustedHostname', () => {
  it.each([
    ['the domain itself', 'https://bigbluebutton.com/'],
    ['a subdomain', 'https://docs.bigbluebutton.org/x'],
    ['a deeper subdomain', 'https://a.b.blindsidenetworks.com/'],
    ['an uppercase host', 'https://WWW.BlindsideNetworks.COM/a'],
    ['a host with a trailing dot', 'https://www.blindsidenetworks.com./a'],
    ['a host with a port', 'https://bigbluebutton.org:8443/'],
    ['http', 'http://bigbluebutton.org/'],
  ])('trusts %s', (_case, url) => {
    expect(isTrustedHostname(link(url).url, trusted)).toBe(true);
  });

  it.each([
    ['a name that only ends with the domain', 'https://evilbigbluebutton.com/'],
    ['a domain used as a subdomain of another', 'https://bigbluebutton.com.evil.example/'],
    ['a longer top-level domain', 'https://bigbluebutton.community/'],
    ['a domain that is a prefix of the entry', 'https://bluebutton.com/'],
    ['an unrelated host', 'https://example.com/'],
  ])('does not trust %s', (_case, url) => {
    expect(isTrustedHostname(link(url).url, trusted)).toBe(false);
  });

  it('matches an international name in its punycode form', () => {
    expect(isTrustedHostname(link('https://www.bücher.example/').url, normalizeTrustedHostnames(['bücher.example'])))
      .toBe(true);
  });

  it('matches an IP literal only when it is listed exactly', () => {
    const ips = normalizeTrustedHostnames(['10.0.0.1']);
    expect(isTrustedHostname(link('http://10.0.0.1/').url, ips)).toBe(true);
    expect(isTrustedHostname(link('http://10.0.0.2/').url, ips)).toBe(false);
  });

  it('trusts nothing with an empty list', () => {
    expect(isTrustedHostname(link('https://bigbluebutton.com/').url, [])).toBe(false);
  });

  it('never sees userinfo: the parser drops links that carry it', () => {
    expect(extractSmartSlideLinks('BBB{"links":[{"url":"https://evil.example@bigbluebutton.com/","label":"X"}]}'))
      .toEqual([]);
  });
});

describe('buildToolbarButtonLabel with trusted hostnames', () => {
  it('shows only the label for a trusted host', () => {
    expect(buildToolbarButtonLabel(link('https://docs.bigbluebutton.org/x', 'Docs'), trusted)).toBe('Docs');
  });

  it('keeps the label at its own length for a trusted host', () => {
    const label = `${'x'.repeat(40)}…`;
    expect(buildToolbarButtonLabel(link('https://bigbluebutton.com/', label), trusted)).toBe(label);
  });

  it('keeps the site for an untrusted host', () => {
    expect(buildToolbarButtonLabel(link('https://evilbigbluebutton.com/', 'Evil'), trusted))
      .toBe('Evil ↗ evilbigbluebutton.com');
  });

  it('keeps the site when no list is given', () => {
    expect(buildToolbarButtonLabel(link('https://bigbluebutton.com/', 'Home')))
      .toBe('Home ↗ bigbluebutton.com');
  });

  it('leaves the tooltip as it is, with the full url', () => {
    expect(buildLinkTooltip(link('https://docs.bigbluebutton.org/x', 'Docs'), null).replace(/\u200B/g, ''))
      .toBe('Docs — open https://docs.bigbluebutton.org/x in a new tab');
  });
});

describe('splitToolbarLinks with trusted hostnames', () => {
  it('counts the shorter text of trusted links', () => {
    const links = [
      link('https://bigbluebutton.com/', 'x'.repeat(40)),
      link('https://docs.bigbluebutton.org/', 'y'.repeat(38)),
    ];
    // With the sites shown, the two texts add up to more than the toolbar budget.
    expect(splitToolbarLinks(links).toolbar).toHaveLength(1);
    expect(splitToolbarLinks(links, trusted).toolbar).toHaveLength(2);
  });
});
