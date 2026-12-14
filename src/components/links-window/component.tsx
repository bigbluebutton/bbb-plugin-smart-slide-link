import * as React from 'react';
import { useEffect, useRef } from 'react';
import { MORE_LINKS_BUTTON_DATA_TEST } from '../smart-slide-link/constants';
import intlMessages from '../smart-slide-link/intl-messages';
import {
  buildLinksWindowItemDataTest,
  buildLinkTooltip,
  buildToolbarButtonLabelParts,
  openSmartSlideLink,
} from '../smart-slide-link/service';
import { LinksWindowProps } from './types';
import './styles.css';

/**
 * The links that do not fit on the presentation toolbar, as a menu that opens above the "+N"
 * button. It is rendered by the client in a floating window; the plugin opens and closes it.
 */
function LinksWindow({
  links, trustedHostnames, intl, onClose,
}: LinksWindowProps): React.ReactElement {
  const menuRef = useRef<HTMLUListElement>(null);
  const items = () => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);

  useEffect(() => {
    items()[0]?.focus();
  }, []);

  useEffect(() => {
    // The client makes the whole window draggable: a drag from an item would move the window
    // and end in a click, and the touch start it cancels would turn a tap into nothing. It
    // listens to touchstart on the element that holds the window in the capture phase, so the
    // touch is stopped on its way down, at the document; the mouse down, which it gets through
    // its React root above that element, is stopped at the menu. No preventDefault: a tap
    // must still click.
    const menu = menuRef.current;
    const stop = (event: Event) => event.stopPropagation();
    const stopTouchOnMenu = (event: Event) => {
      if (menu?.contains(event.target as Node)) event.stopPropagation();
    };
    menu?.addEventListener('mousedown', stop);
    document.addEventListener('touchstart', stopTouchOnMenu, { capture: true, passive: true });
    return () => {
      menu?.removeEventListener('mousedown', stop);
      document.removeEventListener('touchstart', stopTouchOnMenu, { capture: true });
    };
  }, []);

  useEffect(() => {
    const closeOnClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (menuRef.current?.contains(target)) return;
      // "+N" toggles the window itself; the client draws it, so data-test is the only hook.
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
    // Tab leaves the menu: its items are out of the Tab order, so focus goes back to "+N".
    if (event.key === 'Escape' || event.key === 'Tab') {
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
      {links.map((link, index) => {
        const { label, site } = buildToolbarButtonLabelParts(link, trustedHostnames);
        // A slide can list the same link twice, and the list does not change while it is open.
        return (
          // eslint-disable-next-line react/no-array-index-key
          <li key={index} role="none">
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="smart-slide-link-window__item"
              title={buildLinkTooltip(link, intl)}
              data-test={buildLinksWindowItemDataTest(index)}
              onClick={() => {
                openSmartSlideLink(link);
                onClose(true);
              }}
            >
              <span className="smart-slide-link-window__label">{label}</span>
              {/* The site never shrinks: a long label is cut, the destination stays visible. */}
              <span className="smart-slide-link-window__site">{site}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default LinksWindow;
