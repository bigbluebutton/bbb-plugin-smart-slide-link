import {
  describe, expect, it, vi,
} from 'vitest';
import {
  buildToolbarButtonLabel,
  isTrustedUrl,
  normalizeTrustedHostname,
  splitToolbarLinks,
} from '../../src/components/smart-slide-link/service';
import { DEFAULT_TRUSTED_HOSTNAMES } from '../../src/components/smart-slide-link/constants';

vi.mock('bigbluebutton-html-plugin-sdk', async () => (await import('./helpers/sdk-mock')).createSdkMock());

// Links as the parser stores them: the url is the parsed, normalized href.
const link = (url: string, label = 'Label') => ({ url: new URL(url).href, label });
const trusted = DEFAULT_TRUSTED_HOSTNAMES;

describe('normalizeTrustedHostname', () => {
  it.each([
    ['bigbluebutton.com', 'bigbluebutton.com'],
    ['  BigBlueButton.COM.  ', 'bigbluebutton.com'],
    ['bücher.example', 'xn--bcher-kva.example'],
    ['10.0.0.1', '10.0.0.1'],
  ])('reads %j as %j', (entry, expected) => {
    expect(normalizeTrustedHostname(entry)).toBe(expected);
  });

  it.each([
    ['not a string', 42], ['empty', '   '], ['a url', 'https://bigbluebutton.com'],
    ['a path', 'bigbluebutton.com/docs'], ['a port', 'bigbluebutton.com:443'],
    ['a wildcard', '*.bigbluebutton.com'], ['a leading dot', '.bigbluebutton.com'],
    ['a name the url parser rejects', 'exa%mple.com'],
  ])('drops %s', (_case, entry) => {
    expect(normalizeTrustedHostname(entry)).toBeNull();
  });
});

describe('isTrustedUrl', () => {
  it.each([
    ['the domain itself', 'https://bigbluebutton.com/'],
    ['a subdomain', 'https://docs.bigbluebutton.org/x'],
    ['an uppercase host with a trailing dot and a port', 'https://WWW.BlindsideNetworks.COM.:8443/a'],
  ])('trusts %s', (_case, url) => {
    expect(isTrustedUrl(link(url).url, trusted)).toBe(true);
  });

  it.each([
    ['a name that only ends with the domain', 'https://evilbigbluebutton.com/'],
    ['a domain used as a subdomain of another', 'https://bigbluebutton.com.evil.example/'],
    ['a longer top-level domain', 'https://bigbluebutton.community/'],
  ])('does not trust %s', (_case, url) => {
    expect(isTrustedUrl(link(url).url, trusted)).toBe(false);
  });

  it('matches an international name in its punycode form, and an IP only exactly', () => {
    const list = ['xn--bcher-kva.example', '10.0.0.1'];
    expect(isTrustedUrl(link('https://www.bücher.example/').url, list)).toBe(true);
    expect(isTrustedUrl(link('http://10.0.0.1/').url, list)).toBe(true);
    expect(isTrustedUrl(link('http://10.0.0.2/').url, list)).toBe(false);
  });
});

describe('buildToolbarButtonLabel and splitToolbarLinks with trusted hostnames', () => {
  it('shows the label and the arrow, without the site, for a trusted host and keeps the site for an untrusted one', () => {
    expect(buildToolbarButtonLabel(link('https://docs.bigbluebutton.org/x', 'Docs'), trusted)).toBe('Docs ↗');
    expect(buildToolbarButtonLabel(link('https://evilbigbluebutton.com/', 'Evil'), trusted))
      .toBe('Evil ↗ evilbigbluebutton.com');
  });

  it('counts the shorter text of trusted links', () => {
    const links = [
      link('https://bigbluebutton.com/', 'x'.repeat(40)),
      link('https://docs.bigbluebutton.org/', 'y'.repeat(36)),
    ];
    // With the sites shown, the two texts add up to more than the toolbar budget.
    expect(splitToolbarLinks(links, []).toolbar).toHaveLength(1);
    expect(splitToolbarLinks(links, trusted).toolbar).toHaveLength(2);
  });
});
