import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it } from 'vitest';
import { NotFoundPage } from '@/pages/not-found';

it('links back to the home page', () => {
  render(<NotFoundPage />, { wrapper: MemoryRouter });
  expect(
    screen.getByRole('link', { name: 'Go to the home page' }),
  ).toHaveAttribute('href', '/');
});
