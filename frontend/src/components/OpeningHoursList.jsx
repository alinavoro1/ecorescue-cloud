import { DAYS, describeOpenStatus, formatDayHours, todayKey } from '../services/openingHours';

/**
 * Green "Open until 20:00" / grey "Closed · opens tomorrow at 08:00" label.
 */
export function OpenStatusBadge({ openStatus, style }) {
  if (!openStatus) return null;
  const open = openStatus.isOpenNow;
  return (
    <span
      className="badge"
      style={{
        background: open ? 'var(--primary-soft)' : '#f1f5f9',
        color: open ? 'var(--primary-dark)' : '#475569',
        ...style,
      }}
    >
      <i className={`bi ${open ? 'bi-door-open' : 'bi-door-closed'}`} style={{ marginRight: '5px' }}></i>
      {describeOpenStatus(openStatus)}
    </span>
  );
}

/**
 * The weekly opening hours, today in bold.
 */
export default function OpeningHoursList({ hours }) {
  if (!hours || Object.keys(hours).length === 0) return null;
  const today = todayKey();
  return (
    <table style={{ borderCollapse: 'collapse', fontSize: '14px' }}>
      <tbody>
        {DAYS.map(({ key, label }) => (
          <tr key={key} style={{ fontWeight: key === today ? 700 : 400 }}>
            <td style={{ padding: '3px 24px 3px 0', color: key === today ? 'var(--text)' : 'var(--text-muted)' }}>{label}</td>
            <td style={{ padding: '3px 0', color: hours[key] ? 'var(--text)' : 'var(--text-muted)' }}>{formatDayHours(hours[key])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
