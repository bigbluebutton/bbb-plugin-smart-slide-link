import * as React from 'react';
import {
  afterEach, beforeEach, describe, expect, it, vi,
} from 'vitest';
import { Root } from 'react-dom/client';
import { act, render, screen } from '@testing-library/react';
import {
  BbbPluginSdk, FloatingWindow, PresentationDropdownOption, PresentationToolbarButton,
} from 'bigbluebutton-html-plugin-sdk';
import { usePluginIntl, usePluginSettingsState } from '../../src/commons/hooks';
import {
  useCurrentSlideText, useSmartSlideLinks, useTrustedHostnames,
} from '../../src/components/smart-slide-link/hooks';
import SmartSlideLink from '../../src/components/smart-slide-link/component';
import { MAX_TOOLBAR_LINKS } from '../../src/components/smart-slide-link/constants';

vi.mock('bigbluebutton-html-plugin-sdk', async () => (await import('./helpers/sdk-mock')).createSdkMock());
vi.mock('../../src/commons/hooks', () => ({
  useUsageLogging: vi.fn(),
  useDebugSetting: vi.fn(),
  usePluginIntl: vi.fn(),
  usePluginSettingsState: vi.fn(),
}));
vi.mock('../../src/components/smart-slide-link/hooks', () => ({
  useCurrentSlideText: vi.fn(),
  useSmartSlideLinks: vi.fn(),
  useTrustedHostnames: vi.fn(),
}));

const setPresentationToolbarItems = vi.fn();
const setPresentationDropdownItems = vi.fn();
const setFloatingWindows = vi.fn();
const pluginApi = {
  setPresentationToolbarItems,
  setPresentationDropdownItems,
  setFloatingWindows,
};

type ButtonProps = ConstructorParameters<typeof PresentationToolbarButton>[0];
const buttonProps = (call: number): ButtonProps => (
  vi.mocked(PresentationToolbarButton).mock.calls[call][0]
);
const MORE_LINKS_DATA_TEST = 'smartSlideLinkMoreButton';
const moreButtonProps = (): ButtonProps | undefined => (
  vi.mocked(PresentationToolbarButton).mock.calls
    .map(([props]) => props)
    .find((props) => props.dataTest === MORE_LINKS_DATA_TEST)
);
type WindowProps = ConstructorParameters<typeof FloatingWindow>[0];
const lastWindows = (): WindowProps[] => setFloatingWindows.mock.calls.at(-1)?.[0] ?? [];
const clickMoreButton = () => act(() => { moreButtonProps()?.onClick(); });
// Renders the open window's content the way the client does: into an element of the page.
const windowRoots: Root[] = [];
const renderWindowContent = () => {
  const element = document.createElement('div');
  document.body.appendChild(element);
  act(() => { windowRoots.push(lastWindows()[0].contentFunction(element)); });
  return element;
};

afterEach(() => {
  act(() => { windowRoots.splice(0).forEach((root) => root.unmount()); });
  document.body.innerHTML = '';
});
const linksOf = (count: number) => Array.from({ length: count }, (_, i) => (
  { url: `https://l${i}.com`, label: `L${i}` }
));

beforeEach(() => {
  vi.mocked(BbbPluginSdk.getPluginApi).mockReturnValue(pluginApi as never);
  vi.mocked(useCurrentSlideText).mockReturnValue(null);
  vi.mocked(useSmartSlideLinks).mockReturnValue([]);
  vi.mocked(usePluginIntl).mockReturnValue(null);
  // The client draws the "+N" button; the window opens above it.
  const moreButton = document.createElement('button');
  moreButton.setAttribute('data-test', MORE_LINKS_DATA_TEST);
  document.body.appendChild(moreButton);
  vi.mocked(usePluginSettingsState).mockReturnValue({ loading: false, settings: {} });
  vi.mocked(useTrustedHostnames).mockReturnValue([]);
});

describe('SmartSlideLink', () => {
  it('renders nothing to the DOM', () => {
    const { container } = render(<SmartSlideLink pluginUuid="test-uuid" />);
    expect(container.firstChild).toBeNull();
  });

  describe('SDK wiring', () => {
    it('initializes the SDK and reads the plugin api with the given uuid', () => {
      render(<SmartSlideLink pluginUuid="my-uuid" />);
      expect(BbbPluginSdk.initialize).toHaveBeenCalledWith('my-uuid');
      expect(BbbPluginSdk.getPluginApi).toHaveBeenCalledWith('my-uuid');
    });

    it('passes the current slide text to the link parser', () => {
      vi.mocked(useCurrentSlideText).mockReturnValue('some slide text');
      render(<SmartSlideLink pluginUuid="test-uuid" />);
      expect(useCurrentSlideText).toHaveBeenCalledWith(pluginApi);
      expect(useSmartSlideLinks).toHaveBeenCalledWith('some slide text');
    });
  });

  describe('toolbar buttons', () => {
    it('clears the toolbar and menu items when the slide has no links', () => {
      render(<SmartSlideLink pluginUuid="test-uuid" />);
      expect(setPresentationToolbarItems).toHaveBeenCalledWith([]);
      expect(setPresentationDropdownItems).toHaveBeenCalledWith([]);
    });

    it(`registers at most ${MAX_TOOLBAR_LINKS} toolbar buttons`, () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS));
      render(<SmartSlideLink pluginUuid="test-uuid" />);
      expect(setPresentationToolbarItems.mock.calls[0][0]).toHaveLength(MAX_TOOLBAR_LINKS);
      expect(setPresentationDropdownItems).toHaveBeenCalledWith([]);
    });

    it('keeps the presentation menu empty: the links that do not fit go to a floating window', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
      render(<SmartSlideLink pluginUuid="test-uuid" />);

      // The links that fit, plus the "+N" button.
      expect(setPresentationToolbarItems.mock.calls[0][0]).toHaveLength(MAX_TOOLBAR_LINKS + 1);
      const menuCalls = setPresentationDropdownItems.mock.calls;
      expect(menuCalls.every(([items]) => items.length === 0)).toBe(true);
      expect(lastWindows()).toEqual([]);

      clickMoreButton();
      renderWindowContent();
      expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
        `L${MAX_TOOLBAR_LINKS} ↗ l${MAX_TOOLBAR_LINKS}.com`,
        `L${MAX_TOOLBAR_LINKS + 1} ↗ l${MAX_TOOLBAR_LINKS + 1}.com`,
      ]);
    });

    it('adds no "+" button when every link fits on the toolbar', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS));
      render(<SmartSlideLink pluginUuid="test-uuid" />);
      expect(moreButtonProps()).toBeUndefined();
    });

    it('ends the toolbar with a "+N" button counting the links in the window', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 3));
      render(<SmartSlideLink pluginUuid="test-uuid" />);

      const toolbar = setPresentationToolbarItems.mock.calls[0][0];
      expect(toolbar[toolbar.length - 1]).toMatchObject({ label: '+3', dataTest: MORE_LINKS_DATA_TEST });
      expect(moreButtonProps()?.tooltip).toBe('Show 3 more links');
    });

    it('uses the translated "+N" tooltip once the locale messages load', () => {
      const formatMessage = vi.fn(() => 'Mostrar mais 3 links');
      vi.mocked(usePluginIntl).mockReturnValue({ formatMessage } as never);
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 3));
      render(<SmartSlideLink pluginUuid="test-uuid" />);

      expect(formatMessage).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'smartSlideLink.moreButton.tooltip' }),
        { count: 3 },
      );
      expect(moreButtonProps()?.tooltip).toBe('Mostrar mais 3 links');
    });

    it('opens the floating window with "+N", and closes it with a second click', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
      render(<SmartSlideLink pluginUuid="test-uuid" />);

      clickMoreButton();
      expect(lastWindows()).toHaveLength(1);
      expect(lastWindows()[0]).toMatchObject({ movable: true, dataTest: 'smartSlideLinkWindow' });
      expect(typeof lastWindows()[0].top).toBe('number');
      expect(typeof lastWindows()[0].left).toBe('number');
      // Pinned to the top left, so top and left mean the same in a right-to-left page.
      expect(renderWindowContent().style).toMatchObject({ top: '0px', left: '0px' });

      clickMoreButton();
      expect(lastWindows()).toEqual([]);
    });

    it('closes the window when the page is resized', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
      render(<SmartSlideLink pluginUuid="test-uuid" />);
      clickMoreButton();
      expect(lastWindows()).toHaveLength(1);
      act(() => { window.dispatchEvent(new Event('resize')); });
      expect(lastWindows()).toEqual([]);
    });

    it('closes the window when the links change', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
      const { rerender } = render(<SmartSlideLink pluginUuid="test-uuid" />);
      clickMoreButton();
      expect(lastWindows()).toHaveLength(1);

      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 3));
      rerender(<SmartSlideLink pluginUuid="test-uuid" />);
      expect(lastWindows()).toEqual([]);
    });

    describe('focus when the window closes on its own', () => {
      // The client draws the window in an element of the page that carries its data-test.
      const openWindowWithFocusInIt = () => {
        clickMoreButton();
        const element = renderWindowContent();
        element.setAttribute('data-test', 'smartSlideLinkWindow');
        expect(document.activeElement).toBe(screen.getAllByRole('menuitem')[0]);
        return element;
      };
      const moreButton = () => document.querySelector(`[data-test="${MORE_LINKS_DATA_TEST}"]`);
      const nextFrames = (count: number) => act(async () => {
        for (let i = 0; i < count; i += 1) {
          // eslint-disable-next-line no-await-in-loop
          await new Promise((resolve) => { requestAnimationFrame(resolve); });
        }
      });

      beforeEach(() => {
        vi.mocked(useCurrentSlideText).mockReturnValue('slide text');
        vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
      });

      it('gives it back to "+N" on a resize, while the window is still in the page', () => {
        render(<SmartSlideLink pluginUuid="test-uuid" />);
        openWindowWithFocusInIt();

        act(() => { window.dispatchEvent(new Event('resize')); });
        expect(document.activeElement).toBe(moreButton());
      });

      it('gives it to the new "+N" once the next slide\'s text has loaded', async () => {
        const { rerender } = render(<SmartSlideLink pluginUuid="test-uuid" />);
        const windowElement = openWindowWithFocusInIt();

        // A new slide: its text is fetched first, so the links empty and the client removes the
        // window and "+N" together.
        vi.mocked(useCurrentSlideText).mockReturnValue(null);
        vi.mocked(useSmartSlideLinks).mockReturnValue([]);
        rerender(<SmartSlideLink pluginUuid="test-uuid" />);
        windowElement.remove();
        moreButton()?.remove();
        expect(document.activeElement).toBe(document.body);
        await nextFrames(12);

        vi.mocked(useCurrentSlideText).mockReturnValue('next slide text');
        vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 3));
        rerender(<SmartSlideLink pluginUuid="test-uuid" />);
        await nextFrames(2);
        const newMoreButton = document.createElement('button');
        newMoreButton.setAttribute('data-test', MORE_LINKS_DATA_TEST);
        document.body.appendChild(newMoreButton);
        await nextFrames(2);
        expect(document.activeElement).toBe(newMoreButton);
      });

      it('leaves it where the user moved it', () => {
        render(<SmartSlideLink pluginUuid="test-uuid" />);
        openWindowWithFocusInIt();
        const input = document.createElement('input');
        document.body.appendChild(input);
        input.focus();

        act(() => { window.dispatchEvent(new Event('resize')); });
        expect(document.activeElement).toBe(input);
      });

      it('does not move it when the window was not open', () => {
        const { rerender } = render(<SmartSlideLink pluginUuid="test-uuid" />);
        expect(document.activeElement).toBe(document.body);

        vi.mocked(useCurrentSlideText).mockReturnValue('next slide text');
        vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 3));
        rerender(<SmartSlideLink pluginUuid="test-uuid" />);
        expect(document.activeElement).toBe(document.body);
      });
    });

    describe('in presentation fullscreen', () => {
      const setFullscreenElement = (element: Element | null) => act(() => {
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: element });
        document.dispatchEvent(new Event('fullscreenchange'));
      });
      afterEach(() => {
        delete (document as { fullscreenElement?: Element | null }).fullscreenElement;
      });

      it('lists the links that do not fit in the presentation menu and closes the window', () => {
        const windowOpen = vi.spyOn(window, 'open').mockReturnValue(null);
        vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
        render(<SmartSlideLink pluginUuid="test-uuid" />);
        clickMoreButton();
        expect(lastWindows()).toHaveLength(1);

        // The client puts the presentation, not the page, in fullscreen.
        setFullscreenElement(document.createElement('div'));
        expect(lastWindows()).toEqual([]);
        const menuItems = setPresentationDropdownItems.mock.calls.at(-1)?.[0];
        expect(menuItems).toHaveLength(2);
        expect(menuItems[0]).toMatchObject({
          label: `L${MAX_TOOLBAR_LINKS} ↗ l${MAX_TOOLBAR_LINKS}.com`,
          icon: 'external',
          dataTest: 'smartSlideLinkMenuItem-0',
        });
        expect(PresentationDropdownOption).toHaveBeenCalledTimes(2);
        menuItems[1].onClick();
        expect(windowOpen).toHaveBeenLastCalledWith(`https://l${MAX_TOOLBAR_LINKS + 1}.com`, '_blank', 'noopener,noreferrer');

        // No "+N" on the toolbar: its links are in the menu.
        const toolbarDataTests = () => setPresentationToolbarItems.mock.calls.at(-1)?.[0]
          .map((item: ButtonProps) => item.dataTest);
        expect(toolbarDataTests()).toEqual(['smartSlideLinkButton-0', 'smartSlideLinkButton-1']);

        setFullscreenElement(null);
        expect(setPresentationDropdownItems).toHaveBeenLastCalledWith([]);
        expect(toolbarDataTests()).toContain(MORE_LINKS_DATA_TEST);
      });

      it('keeps the floating window when the whole page is in fullscreen', () => {
        vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
        render(<SmartSlideLink pluginUuid="test-uuid" />);
        setFullscreenElement(document.documentElement);
        expect(setPresentationDropdownItems).toHaveBeenLastCalledWith([]);
        clickMoreButton();
        expect(lastWindows()).toHaveLength(1);
      });
    });

    it('closes the window when the plugin unmounts', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
      const { unmount } = render(<SmartSlideLink pluginUuid="test-uuid" />);
      clickMoreButton();
      expect(lastWindows()).toHaveLength(1);
      unmount();
      expect(lastWindows()).toEqual([]);
    });

    it('opens its own link, safely, and closes the window when a window item is clicked', () => {
      const windowOpen = vi.spyOn(window, 'open').mockReturnValue(null);
      vi.mocked(useSmartSlideLinks).mockReturnValue(linksOf(MAX_TOOLBAR_LINKS + 2));
      render(<SmartSlideLink pluginUuid="test-uuid" />);
      clickMoreButton();
      renderWindowContent();

      act(() => { screen.getAllByRole('menuitem')[1].click(); });
      expect(windowOpen).toHaveBeenLastCalledWith(`https://l${MAX_TOOLBAR_LINKS + 1}.com`, '_blank', 'noopener,noreferrer');
      expect(lastWindows()).toEqual([]);
    });

    it('registers one button per link, in order, labelled with the link label and its site', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue([
        { url: 'https://a.com', label: 'A' },
        { url: 'https://b.com', label: 'B' },
      ]);
      render(<SmartSlideLink pluginUuid="test-uuid" />);

      expect(PresentationToolbarButton).toHaveBeenCalledTimes(2);
      expect(buttonProps(0)).toMatchObject({ label: 'A ↗ a.com', dataTest: 'smartSlideLinkButton-0' });
      expect(buttonProps(1)).toMatchObject({ label: 'B ↗ b.com', dataTest: 'smartSlideLinkButton-1' });
      const [buttons] = setPresentationToolbarItems.mock.calls[0];
      expect(buttons).toHaveLength(2);
    });

    it('uses the label and the url as tooltip, in English, until the locale messages load', () => {
      vi.mocked(useSmartSlideLinks).mockReturnValue([{ url: 'https://example.com/', label: 'Example' }]);
      render(<SmartSlideLink pluginUuid="test-uuid" />);
      expect(buttonProps(0).tooltip?.replace(/\u200B/g, ''))
        .toBe('Example \u2014 open https://example.com/ in a new tab');
    });

    it('uses the translated tooltip once the locale messages load', () => {
      const formatMessage = vi.fn(() => 'Example \u2014 abrir https://example.com/ em uma nova aba');
      vi.mocked(usePluginIntl).mockReturnValue({ formatMessage } as never);
      vi.mocked(useSmartSlideLinks).mockReturnValue([{ url: 'https://example.com/', label: 'Example' }]);

      render(<SmartSlideLink pluginUuid="test-uuid" />);

      expect(formatMessage).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'smartSlideLink.button.tooltip' }),
        { label: 'Example', url: 'https:/\u200B/\u200Bexample.com/\u200B' },
      );
      expect(buttonProps(0).tooltip).toBe('Example \u2014 abrir https://example.com/ em uma nova aba');
    });

    it('replaces the toolbar items when the links change', () => {
      const { rerender } = render(<SmartSlideLink pluginUuid="test-uuid" />);
      expect(setPresentationToolbarItems).toHaveBeenLastCalledWith([]);

      vi.mocked(useSmartSlideLinks).mockReturnValue([{ url: 'https://new.com', label: 'New' }]);
      rerender(<SmartSlideLink pluginUuid="test-uuid" />);

      expect(setPresentationToolbarItems).toHaveBeenCalledTimes(2);
      expect(buttonProps(0)).toMatchObject({ label: 'New ↗ new.com' });
    });

    it('opens its own link, safely, when a button is clicked', () => {
      const windowOpen = vi.spyOn(window, 'open').mockReturnValue(null);
      vi.mocked(useSmartSlideLinks).mockReturnValue([
        { url: 'https://first.com', label: 'First' },
        { url: 'https://second.com', label: 'Second' },
      ]);
      render(<SmartSlideLink pluginUuid="test-uuid" />);

      buttonProps(1).onClick();
      expect(windowOpen).toHaveBeenLastCalledWith('https://second.com', '_blank', 'noopener,noreferrer');
      buttonProps(0).onClick();
      expect(windowOpen).toHaveBeenLastCalledWith('https://first.com', '_blank', 'noopener,noreferrer');
    });
  });
});

describe('SmartSlideLink with trusted hostnames', () => {
  it('shows the label and the arrow, without the site, for trusted links, on the toolbar and in the window', () => {
    vi.mocked(useTrustedHostnames).mockReturnValue(['bigbluebutton.org']);
    vi.mocked(useSmartSlideLinks).mockReturnValue([
      { url: 'https://docs.bigbluebutton.org/x', label: 'Docs' },
      { url: 'https://example.com/', label: 'Other' },
      { url: 'https://www.bigbluebutton.org/', label: 'Site' },
    ]);
    render(<SmartSlideLink pluginUuid="test-uuid" />);

    expect(buttonProps(0)).toMatchObject({ label: 'Docs ↗' });
    expect(buttonProps(1)).toMatchObject({ label: 'Other ↗ example.com' });

    clickMoreButton();
    renderWindowContent();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Site ↗']);
  });
});
