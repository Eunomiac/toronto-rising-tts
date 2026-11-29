import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DistrictPanel } from './DistrictPanel';
import type { DistrictFeatureCollection } from './types';

const districts: DistrictFeatureCollection['features'] = [{
  type: 'Feature',
  id: 'Rosedale',
  properties: {
    key: 'Rosedale',
    name: 'Rosedale',
    kind: 'district',
    sourceElement: 'path',
    fillRule: 'evenodd',
    sourceRingCount: 1,
    huntingDifficulty: 6,
    resonancePlus: 'phlegmatic',
    resonanceMinus: 'melancholic',
    aspectAdvantage: null,
    affair: 3,
    association: 4,
    clout: 5,
    utility: 2,
    aspects: [
      { title: 'Think Of Me', content: '+2 Dominate for Lasombra.' },
      { title: 'Smooth Criminal', content: '+2 Stealth and Larceny.' },
    ],
    domainControl: {
      minor: '+1 to Occult Rolls',
      major: '+1 to Occult Rolls',
      full: 'Free Reroll',
    },
  },
  geometry: { type: 'MultiPolygon', coordinates: [[[[-79.4, 43.6], [-79.3, 43.6], [-79.4, 43.6]]]] },
}];

describe('DistrictPanel', () => {
  it('hides itself when nothing is selected', () => {
    const { container } = render(<DistrictPanel districts={districts} selectedKey={null} onClear={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows structured district card facts', async () => {
    const onClear = vi.fn();
    render(<DistrictPanel districts={districts} selectedKey="Rosedale" onClear={onClear} />);
    const panel = screen.getByTestId('selected-district');
    expect(panel).toHaveTextContent('Rosedale');
    expect(panel).toHaveTextContent('Phlegmatic +');
    expect(panel).toHaveTextContent('Melancholic −');
    expect(panel).toHaveTextContent('Hunting difficulty');
    expect(panel).toHaveTextContent('6');
    expect(panel).toHaveTextContent('Think Of Me');
    expect(panel).toHaveTextContent('+2 Dominate for Lasombra.');
    expect(panel).toHaveTextContent('Free Reroll');
    await userEvent.click(screen.getByRole('button', { name: 'Smooth Criminal' }));
    expect(panel).toHaveTextContent('+2 Stealth and Larceny.');
    await userEvent.click(screen.getByRole('button', { name: 'Close district details' }));
    expect(onClear).toHaveBeenCalled();
  });
});
