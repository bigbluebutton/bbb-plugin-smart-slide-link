import * as React from 'react';
import { useEffect, useRef } from 'react';
import { MORE_LINKS_BUTTON_DATA_TEST } from '../smart-slide-link/constants';
import intlMessages from '../smart-slide-link/intl-messages';
import {
  buildLinksWindowItemDataTest,
  buildLinkTooltip,
  buildToolbarButtonLabel,
  openSmartSlideLink,
} from '../smart-slide-link/service';
import { LinksWindowProps } from './types';
import './styles.css';

/**
 * The links that do not fit on the presentation toolbar, as a menu that opens above the "+N"
 * button. It is rendered by the client in a floating window; the plugin opens and closes it.
 */
function LinksWindow({ links, intl, onClose }: LinksWindowProps): React.ReactElement {
  const menuRef = useRef<HTMLUListElement>(null);
  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    items()[0]?.focus();
  }, []);

  useEffect(() => {
    const closeOnClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (menuRef.current?.contains(target)) return;
      // The "+N" button toggles the window itself.
      if (target.closest?.(`[data-test="${MORE_LINKS_BUTTON_DATA_TEST}"]`)) return;
      onClose(false);
    };
    document.addEventListener('mousedown', closeOnClickOutside);
    return () => document.removeEventListener('mousedown', closeOnClickOutside);
  }, [onClose]);

  const moveFocus = (event: React.KeyboardEvent<HTMLUListElement>) => {
    const all = items();
    const current = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = {
      ArrowDown: (current + 1) % all.length,
      ArrowUp: (current - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[event.key];
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose(true);
    } else if (next !== undefined) {
      event.preventDefault();
      all[next]?.focus();
    }
  };

  return (
    <ul
      ref={menuRef}
      role="menu"
      aria-label={intl
        ? intl.formatMessage(intlMessages.linksWindowLabel)
        : intlMessages.linksWindowLabel.defaultMessage as string}
      className="smart-slide-link-window"
      onKeyDown={moveFocus}
    >
      {links.map((link, index) => (
        <li key={`${link.url} ${link.label}`} role="none">
          <button
            type="button"
            role="menuitem"
            className="smart-slide-link-window__item"
            title={buildLinkTooltip(link, intl)}
            data-test={buildLinksWindowItemDataTest(index)}
            onClick={() => {
              openSmartSlideLink(link);
              onClose(false);
            }}
          >
            {buildToolbarButtonLabel(link)}
          </button>
        </li>
      ))}
    </ul>
  );
}

export default LinksWindow;
