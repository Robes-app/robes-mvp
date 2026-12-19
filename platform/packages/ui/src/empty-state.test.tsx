import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { seriousViolations } from '../test/axe';
import { Button } from './button';
import { EmptyState } from './empty-state';

describe('EmptyState', () => {
  it('shows a title, body and one door', () => {
    render(
      <EmptyState
        title="Left free."
        body="Add a piece and Robes will dress it three ways."
        action={<Button>Add a piece</Button>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Left free.' })).toBeInTheDocument();
    expect(screen.getByText('Add a piece and Robes will dress it three ways.')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('draws its art in place of the icon, on the warm card', () => {
    render(
      <EmptyState
        title="Start with the basics"
        icon={<span data-testid="icon" />}
        art={<span data-testid="art" />}
        action={<Button>Add pieces</Button>}
      />,
    );
    expect(screen.getByTestId('art')).toBeInTheDocument();
    expect(screen.queryByTestId('icon')).toBeNull();
    expect(screen.getByRole('heading').closest('section')).toHaveClass('bg-selected');
  });

  it('has no serious accessibility violations', async () => {
    render(
      <main>
        <EmptyState
          title="Left free."
          body="Nothing planned this week."
          action={<Button>Plan a day</Button>}
        />
      </main>,
    );
    expect(await seriousViolations()).toEqual([]);
  });
});
