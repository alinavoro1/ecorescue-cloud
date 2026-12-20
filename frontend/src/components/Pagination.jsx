/**
 * Page navigation for lists. Renders nothing when everything fits on one page.
 */
export default function Pagination({ page, totalPages, onPageChange, totalItems }) {
  if (totalPages <= 1) return null;

  const goTo = (target) => {
    onPageChange(Math.min(Math.max(1, target), totalPages));
  };

  return (
    <nav
      aria-label="Pagination"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', margin: '20px 0 4px', flexWrap: 'wrap' }}
    >
      <button
        type="button"
        className="eco-btn eco-btn-ghost"
        style={{ padding: '6px 14px', fontSize: '13px' }}
        onClick={() => goTo(page - 1)}
        disabled={page <= 1}
        aria-label="Previous page"
      >
        ← Previous
      </button>
      <span style={{ fontSize: '13px', color: 'var(--text-muted)', fontWeight: 600 }}>
        Page {page} of {totalPages}
        {typeof totalItems === 'number' && ` • ${totalItems} items`}
      </span>
      <button
        type="button"
        className="eco-btn eco-btn-ghost"
        style={{ padding: '6px 14px', fontSize: '13px' }}
        onClick={() => goTo(page + 1)}
        disabled={page >= totalPages}
        aria-label="Next page"
      >
        Next →
      </button>
    </nav>
  );
}
