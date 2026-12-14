import * as React from 'react';
import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import LinksWindow from '../../src/components/links-window/component';

vi.mock('bigbluebutton-html-plugin-sdk', async () => (await import('./helpers/sdk-mock')).createSdkMock());

const links = [
  { url: 'https://a.example/', label: 'Alpha' },
  { url: 'https://b.example/', label: 'Beta' },
  { url: 'https://c.example/', label: 'Gamma' },
];
const onClose = vi.fn();
const renderWindow = (intl = null, trustedHostnames: string[] = []) => render(
  <LinksWindow links={links} trustedHostnames={trustedHostnames} intl={intl} onClose={onClose} />,
);
const items = () => screen.getAllByRole('menuitem');

beforeEach(() => {
  onClose.mockReset();
});

describe('LinksWindow', () => {
  it('lists the links as menu items, with the button text and tooltip', () => {
    renderWindow();
    expect(screen.getByRole('menu', { name: 'More links from this slide' })).toBeInTheDocument();
    expect(items().map((item) => item.textContent)).toEqual([
      'Alpha ↗ a.example', 'Beta ↗ b.example', 'Gamma ↗ c.example',
    ]);
    // The site is its own part of the item, so a long label is cut without hiding it.
    expect(items()[0].querySelector('.smart-slide-link-window__site')?.textContent)
      .toBe(' ↗ a.example');
    expect(items()[0].getAttribute('title')?.replace(/\u200B/g, ''))
      .toBe('Alpha — open https://a.example/ in a new tab');
  });

  it('shows a trusted link as its label and the arrow, with the arrow in the part that never shrinks', () => {
    renderWindow(null, ['b.example']);
    expect(items().map((item) => item.textContent)).toEqual([
      'Alpha ↗ a.example', 'Beta ↗', 'Gamma ↗ c.example',
    ]);
    expect(items()[1].querySelector('.smart-slide-link-window__site')?.textContent).toBe(' ↗');
  });

  it('moves the focus to the first link when it opens', () => {
    renderWindow();
    expect(items()[0]).toHaveFocus();
  });

  it('moves the focus with the arrow, Home and End keys', () => {
    renderWindow();
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(items()[1]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'End' });
    expect(items()[2]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(items()[0]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(items()[2]).toHaveFocus();
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(items()[0]).toHaveFocus();
  });

  it.each(['Escape', 'Tab'])('closes with %s, giving the focus back to the "+N" button', (key) => {
    renderWindow();
    fireEvent.keyDown(screen.getByRole('menu'), { key });
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it.each(['mouseDown', 'touchStart'] as const)(
    'keeps a %s inside it from reaching the client, which would drag the window',
    (type) => {
      renderWindow();
      // The client's draggable listens to touchstart in the capture phase on the element that
      // holds the window, and to mousedown through its React root, above it.
      const onClient = vi.fn();
      const eventName = type.toLowerCase();
      const capture = type === 'touchStart';
      document.body.addEventListener(eventName, onClient, { capture });
      fireEvent[type](items()[0]);
      document.body.removeEventListener(eventName, onClient, { capture });
      expect(onClient).not.toHaveBeenCalled();
    },
  );

  it('closes on a click outside of it, but not on a click inside it or on the "+N" button', () => {
    const moreButton = document.createElement('button');
    moreButton.setAttribute('data-test', 'smartSlideLinkMoreButton');
    document.body.appendChild(moreButton);
    renderWindow();

    fireEvent.mouseDown(items()[1]);
    fireEvent.mouseDown(moreButton);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalledWith(false);
    moreButton.remove();
  });
});
