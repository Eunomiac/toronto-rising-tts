/**
 * @vitest-environment jsdom
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { CardModal } from './CardModal';

afterEach(() => {
  cleanup();
});

describe('CardModal pinch zoom', () => {
  it('double-clicks to zoom the card stage above 1x', () => {
    const { getByTestId } = render(
      <CardModal open onClose={() => undefined} ariaLabel="Test card">
        <img data-card-surface src="about:blank" alt="card" />
      </CardModal>,
    );
    const stage = getByTestId('card-zoom-stage');
    fireEvent.doubleClick(stage, { clientX: 200, clientY: 200 });
    expect(Number(stage.getAttribute('data-scale'))).toBeGreaterThan(1);
  });

  it('resets zoom when the modal closes', () => {
    const { getByTestId, rerender, queryByTestId } = render(
      <CardModal open onClose={() => undefined} ariaLabel="Test card">
        <img data-card-surface src="about:blank" alt="card" />
      </CardModal>,
    );
    const stage = getByTestId('card-zoom-stage');
    fireEvent.doubleClick(stage, { clientX: 200, clientY: 200 });
    rerender(
      <CardModal open={false} onClose={() => undefined} ariaLabel="Test card">
        <img data-card-surface src="about:blank" alt="card" />
      </CardModal>,
    );
    expect(queryByTestId('card-zoom-stage')).toBeNull();
    rerender(
      <CardModal open onClose={() => undefined} ariaLabel="Test card">
        <img data-card-surface src="about:blank" alt="card" />
      </CardModal>,
    );
    expect(getByTestId('card-zoom-stage').getAttribute('data-scale')).toBe('1.00');
  });

  it('closes when the top-right X is clicked', () => {
    let closed = false;
    const { getByTestId } = render(
      <CardModal open onClose={() => { closed = true; }} ariaLabel="Test card">
        <img data-card-surface src="about:blank" alt="card" />
      </CardModal>,
    );
    fireEvent.click(getByTestId('card-modal-close'));
    expect(closed).toBe(true);
  });

  it('closes when clicking the dimmed backdrop away from the card', () => {
    let closed = false;
    const { getByRole } = render(
      <CardModal open onClose={() => { closed = true; }} ariaLabel="Test card">
        <img data-card-surface src="about:blank" alt="card" />
      </CardModal>,
    );
    fireEvent.mouseDown(getByRole('dialog'), { clientX: 4, clientY: 4 });
    expect(closed).toBe(true);
  });
});
