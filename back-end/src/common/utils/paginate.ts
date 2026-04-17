import { PaginationQuery } from '@common/dto/pagination.dto';

export function paginate(query: PaginationQuery) {
  const { page, limit, sortBy, sortOrder } = query;
  const skip = (page - 1) * limit;
  const take = limit;
  const orderBy = sortBy ? { [sortBy]: sortOrder } : { createdAt: sortOrder };

  return { skip, take, orderBy };
}
