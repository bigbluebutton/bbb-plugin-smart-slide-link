import { test, expect } from '@playwright/test';
import { elements as e } from '../elements';
import {
  goToSlide,
  ISOLATED,
  setupSmartSlideLinkMeeting,
  SLIDES,
  SmartSlideLinkMeeting,
  waitForPresentation,
} from '../helpers';

test.describe('Smart Slide Link Plugin - Behavioral', () => {
  test.describe.configure({ mode: ISOLATED ? 'default' : 'serial' });

  let meeting: SmartSlideLinkMeeting | undefined;

  if (ISOLATED) {
    test.beforeEach(async ({ browser, request }, testInfo) => {
      meeting = await setupSmartSlideLinkMeeting(browser, request, testInfo);
      if (meeting) await waitForPresentation(meeting.modPage);
    });
    test.afterEach(async () => { await meeting?.context.close(); });
  } else {
    test.beforeAll(async ({ browser, request }, testInfo) => {
      meeting = await setupSmartSlideLinkMeeting(browser, request, testInfo);
      if (meeting) await waitForPresentation(meeting.modPage);
    });
    test.afterAll(async () => { await meeting?.context.close(); });
    // Each test starts from the first slide, whatever slide the previous one ended on.
    test.afterEach(async () => {
      if (meeting) await goToSlide(meeting.modPage, SLIDES.withLinks.number);
    });
  }

  test('should open the link in a new tab, without access to the client window', async () => {
    const { modPage, context } = meeting!;
    const [link] = SLIDES.withLinks.links;
    // Answer the link locally: the test checks where the tab goes, not the external site.
    await context.route(link.url, (route) => route.fulfill({ status: 200, body: 'ok' }));

    const [newTab] = await Promise.all([
      context.waitForEvent('page'),
      modPage.getLocator(e.smartSlideLinkButton(0)).click(),
    ]);
    await newTab.waitForURL(link.url);

    expect(await newTab.evaluate(() => window.opener), 'the new tab should have no opener').toBeNull();
    await newTab.close();
    await context.unroute(link.url);
  });

  test('should remove the buttons on a slide without links', async () => {
    const { modPage } = meeting!;
    await modPage.hasElement(e.smartSlideLinkButtons, 'the first slide should have link buttons');

    await goToSlide(modPage, SLIDES.withoutLinks.number);

    await modPage.wasRemoved(e.smartSlideLinkButtons, 'a slide without links should have no buttons');
  });

  test('should replace the buttons with the next slide\'s links', async () => {
    const { modPage } = meeting!;
    const [link] = SLIDES.markerInProse.links;

    // Slide 3 also says "Welcome to BBB!" before the links, so this covers a marker word
    // that appears in the slide's prose.
    await goToSlide(modPage, SLIDES.markerInProse.number);

    await expect(modPage.getLocator(e.smartSlideLinkButtons)).toHaveCount(1);
    await modPage.hasText(e.smartSlideLinkButton(0), link.label, 'should show the third slide\'s link');
  });

  test('should show the label and the arrow of a trusted site, and the site of any other', async () => {
    const { modPage } = meeting!;
    const { trusted, untrusted } = SLIDES.trustedSites;

    await goToSlide(modPage, SLIDES.trustedSites.number);

    await expect(modPage.getLocator(e.smartSlideLinkButton(0))).toHaveText(`${trusted.label} ↗`);
    await expect(modPage.getLocator(e.smartSlideLinkButton(1)))
      .toHaveText(`${untrusted.label} ↗ ${untrusted.host}`);
    // The tooltip still tells where the trusted link goes.
    await modPage.getLocator(e.smartSlideLinkButton(0)).hover();
    await modPage.hasText(e.tooltip, trusted.host, 'the tooltip should show the trusted url');
  });

  test('should list the links that do not fit on the toolbar in a floating window', async () => {
    const { modPage, context } = meeting!;
    const { toolbarLinks, windowLinks } = SLIDES.moreLinksThanFit;

    await goToSlide(modPage, SLIDES.moreLinksThanFit.number);
    await expect(modPage.getLocator(e.smartSlideLinkButtons)).toHaveCount(toolbarLinks.length);
    await modPage.hasText(e.moreLinksButton, `+${windowLinks.length}`, 'should count the other links');

    await modPage.getLocator(e.moreLinksButton).click();
    await expect(modPage.getLocator(e.linksWindowItems)).toHaveCount(windowLinks.length);
    await modPage.hasText(e.linksWindowItem(0), windowLinks[0].label, 'should list the first other link');
    await modPage.getLocator(e.linksWindowItem(0)).press('Escape');
    await modPage.wasRemoved(e.linksWindowItems, 'Escape should close the window');
    await modPage.getLocator(e.moreLinksButton).click();
    await modPage.getLocator(e.linksWindowItem(0)).press('Tab');
    await modPage.wasRemoved(e.linksWindowItems, 'Tab should close the window');
    await expect(modPage.getLocator(e.moreLinksButton)).toBeFocused();

    // A resize closes the window on its own: the focus that was in it goes back to "+N".
    await modPage.getLocator(e.moreLinksButton).press('Enter');
    await expect(modPage.getLocator(e.linksWindowItem(0))).toBeFocused();
    const viewport = modPage.page.viewportSize()!;
    await modPage.page.setViewportSize({ width: viewport.width - 80, height: viewport.height });
    await modPage.wasRemoved(e.linksWindowItems, 'a resize should close the window');
    await expect(modPage.getLocator(e.moreLinksButton)).toBeFocused();
    await modPage.page.setViewportSize(viewport);

    const [link] = windowLinks;
    await context.route(link.url, (route) => route.fulfill({ status: 200, body: 'ok' }));
    await modPage.getLocator(e.moreLinksButton).click();
    const [newTab] = await Promise.all([
      context.waitForEvent('page'),
      modPage.getLocator(e.linksWindowItem(0)).click(),
    ]);
    await newTab.waitForURL(link.url);
    expect(await newTab.evaluate(() => window.opener), 'the new tab should have no opener').toBeNull();
    await newTab.close();
    await context.unroute(link.url);
    await modPage.wasRemoved(e.linksWindowItems, 'opening a link should close the window');

    // The window cannot be seen over the presentation in fullscreen: the presentation options
    // menu lists those links there.
    await modPage.getLocator(e.presentationOptionsButton).click();
    await modPage.getLocator(e.presentationFullscreen).click();
    await modPage.getLocator(e.presentationOptionsButton).click();
    await expect(modPage.getLocator(e.smartSlideLinkMenuItems)).toHaveCount(windowLinks.length);
    await modPage.hasText(e.smartSlideLinkMenuItems, windowLinks[0].label, 'should list the other links in the menu');
    await modPage.page.keyboard.press('Escape');
    await modPage.page.evaluate(() => document.exitFullscreen());
  });

  test('should restore the buttons when going back to a slide with links', async () => {
    const { modPage } = meeting!;

    await goToSlide(modPage, SLIDES.withoutLinks.number);
    await modPage.wasRemoved(e.smartSlideLinkButtons, 'buttons should go away on the slide without links');
    await goToSlide(modPage, SLIDES.withLinks.number);

    await expect(modPage.getLocator(e.smartSlideLinkButtons))
      .toHaveCount(SLIDES.withLinks.links.length);
  });
});
