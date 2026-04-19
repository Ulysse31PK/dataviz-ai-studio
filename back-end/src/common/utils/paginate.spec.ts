import { paginate } from './paginate';

describe('paginate', () => {
  it('calculates skip as (page - 1) * limit', () => {
    const { skip } = paginate({ page: 1, limit: 10, sortOrder: 'asc' });
    expect(skip).toBe(0);
  });

  it('calculates skip for page 2', () => {
    const { skip } = paginate({ page: 2, limit: 20, sortOrder: 'asc' });
    expect(skip).toBe(20);
  });

  it('calculates skip for page 5 with limit 10', () => {
    const { skip } = paginate({ page: 5, limit: 10, sortOrder: 'desc' });
    expect(skip).toBe(40);
  });

  it('sets take equal to limit', () => {
    const { take } = paginate({ page: 1, limit: 25, sortOrder: 'asc' });
    expect(take).toBe(25);
  });

  it('uses sortBy field when provided', () => {
    const { orderBy } = paginate({ page: 1, limit: 10, sortBy: 'name', sortOrder: 'asc' });
    expect(orderBy).toEqual({ name: 'asc' });
  });

  it('falls back to createdAt when sortBy is not provided', () => {
    const { orderBy } = paginate({ page: 1, limit: 10, sortOrder: 'desc' });
    expect(orderBy).toEqual({ createdAt: 'desc' });
  });

  it('preserves sortOrder in orderBy', () => {
    const { orderBy } = paginate({ page: 1, limit: 10, sortBy: 'totalAmount', sortOrder: 'desc' });
    expect(orderBy).toEqual({ totalAmount: 'desc' });
  });
});
