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
    affair: 4,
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

  it('shows structured district card facts without the old hunting line', async () => {
    const onClear = vi.fn();
    render(<DistrictPanel districts={districts} selectedKey="Rosedale" onClear={onClear} />);
    const panel = screen.getByTestId('selected-district');
    expect(panel).toHaveTextContent('Rosedale');
    expect(panel).toHaveTextContent('Phlegmatic +');
    expect(panel).toHaveTextContent('Melancholic −');
    const droplets = panel.querySelector('.district-panel__droplets');
    expect(droplets).toHaveAttribute('aria-label', 'Hunting difficulty 6');
    expect(droplets?.querySelectorAll('img.district-panel__droplet')).toHaveLength(6);
    expect(panel).not.toHaveTextContent('Hunting difficulty 6');
    expect(panel).toHaveTextContent('Think Of Me');
    expect(panel).toHaveTextContent('+2 Dominate for Lasombra.');
    expect(panel).toHaveTextContent('Free Reroll');
    expect(panel.querySelector('.district-panel__stat-label')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Affair 4' }));
    expect(panel).toHaveTextContent('AFFAIR:');
    expect(panel).toHaveTextContent('Prosperous');

    await userEvent.click(screen.getByRole('button', { name: 'Smooth Criminal' }));
    expect(panel).toHaveTextContent('+2 Stealth and Larceny.');
    await userEvent.click(screen.getByRole('button', { name: 'Close district details' }));
    expect(onClear).toHaveBeenCalled();
  });
});
