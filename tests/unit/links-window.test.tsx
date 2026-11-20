import * as React from 'react';
import {
  beforeEach, describe, expect, it, vi,
} from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createIntl } from 'react-intl';
import LinksWindow from '../../src/components/links-window/component';

vi.mock('bigbluebutton-html-plugin-sdk', async () => (await import('./helpers/sdk-mock')).createSdkMock());

const links = [
  { url: 'https://a.example/', label: 'Alpha' },
  { url: 'https://b.example/', label: 'Beta' },
  { url: 'https://c.example/', label: 'Gamma' },
];
const onClose = vi.fn();
const renderWindow = (intl = null) => render(
  <LinksWindow links={links} intl={intl} onClose={onClose} />,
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
    expect(items()[0].getAttribute('title')?.replace(/\u200B/g, ''))
      .toBe('Alpha — open https://a.example/ in a new tab');
    expect(items()[2]).toHaveAttribute('data-test', 'smartSlideLinkWindowItem-2');
  });

  it('uses the translated name once the locale messages load', () => {
    const intl = createIntl({ locale: 'pt-BR', messages: { 'smartSlideLink.linksWindow.label': 'Mais links deste slide' } });
    renderWindow(intl as never);
    expect(screen.getByRole('menu', { name: 'Mais links deste slide' })).toBeInTheDocument();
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

  it('closes with Escape, giving the focus back to the "+N" button', () => {
    renderWindow();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it('opens a link, safely, and closes when an item is clicked', () => {
    const windowOpen = vi.spyOn(window, 'open').mockReturnValue(null);
    renderWindow();
    fireEvent.click(items()[1]);
    expect(windowOpen).toHaveBeenCalledWith('https://b.example/', '_blank', 'noopener,noreferrer');
    expect(onClose).toHaveBeenCalledWith(false);
  });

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
