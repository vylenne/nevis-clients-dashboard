import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom does not implement scrolling; the chart scrolls the active month into view.
Element.prototype.scrollIntoView = function scrollIntoView() {
  // No layout in jsdom: nothing to scroll.
};

afterEach(() => {
  cleanup();
});
