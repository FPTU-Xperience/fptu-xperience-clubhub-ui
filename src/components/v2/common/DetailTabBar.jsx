import { useImperativeHandle, useLayoutEffect, useRef } from 'react';
import './DetailTabBar.scss';

export default function DetailTabBar({ as: Element = 'div', className = '', listRef, children, ...props }) {
    const listElement = useRef(null);
    const placement = useRef(null);
    useImperativeHandle(listRef, () => listElement.current, [Element]);

    useLayoutEffect(() => {
        const list = listElement.current;
        const buttons = [...list.querySelectorAll(':scope > button')];

        function positionIndicator(animate) {
            const active = buttons.find((button) => button.matches('[aria-selected="true"], [aria-pressed="true"]'));
            if (!active) {
                delete list.dataset.activeIndicator;
                placement.current = null;
                return;
            }

            const frame = list.getBoundingClientRect();
            const button = active.getBoundingClientRect();
            const left = button.left - frame.left - list.clientLeft;
            // Measure the row before the selected button's visual lift.
            const top = active.offsetTop;
            const bounds = `${left},${top},${button.width},${button.height}`;
            const previous = placement.current;
            if (previous?.active === active && previous.bounds === bounds) return;

            list.dataset.activeIndicator = animate && previous && previous.active !== active ? 'sliding' : 'ready';
            list.style.setProperty('--detail-tabs-active-x', `${left}px`);
            list.style.setProperty('--detail-tabs-active-y', `${top}px`);
            list.style.setProperty('--detail-tabs-active-width', `${button.width}px`);
            list.style.setProperty('--detail-tabs-active-height', `${button.height}px`);
            placement.current = { active, bounds };
        }

        positionIndicator(true);
        if (typeof ResizeObserver === 'undefined') return undefined;
        const observer = new ResizeObserver(() => positionIndicator(false));
        observer.observe(list);
        buttons.forEach((button) => observer.observe(button));
        return () => observer.disconnect();
    }, [Element, children]);

    return (
        <div className="v2-detail-tab-bar">
            <Element ref={listElement} className={`v2-detail-tab-list ${className}`} {...props}>
                {children}
            </Element>
        </div>
    );
}
