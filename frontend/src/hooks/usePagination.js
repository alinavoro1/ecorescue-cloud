import { useState } from 'react';

/**
 * Client-side pagination for a list.
 * The current page is clamped to the available pages, so it stays valid
 * when the list shrinks (filters, deletions) without needing an effect.
 */
export default function usePagination(items, pageSize = 12) {
  const list = items || [];
  const [requestedPage, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const pageItems = list.slice((page - 1) * pageSize, page * pageSize);

  return { page, setPage, totalPages, pageItems, totalItems: list.length };
}
