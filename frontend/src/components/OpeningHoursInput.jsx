import { DAYS, isAllDay } from '../services/openingHours';

const timeInputStyle = { padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: '13px', width: '122px', flex: 'none' };
const selectStyle = { padding: '6px 8px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', fontSize: '13px', width: '128px', flex: 'none' };

const modeOf = (day) => (!day ? 'closed' : isAllDay(day) ? 'allday' : 'open');

/**
 * Weekly opening hours editor: for every day the store is closed, open between two times, or open 24 hours.
 */
export default function OpeningHoursInput({ value, onChange }) {
  const setDay = (key, day) => onChange({ ...value, [key]: day });

  const changeMode = (key, mode) => {
    if (mode === 'closed') setDay(key, null);
    else if (mode === 'allday') setDay(key, { open: '00:00', close: '24:00' });
    else setDay(key, { open: '08:00', close: '20:00' });
  };

  const copyMondayToWeekdays = () => {
    onChange({ ...value, tue: value.mon, wed: value.mon, thu: value.mon, fri: value.mon });
  };

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '10px 12px' }}>
      {DAYS.map(({ key, label, short }) => {
        const day = value?.[key] ?? null;
        const mode = modeOf(day);
        return (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 0', flexWrap: 'wrap' }}>
            <span title={label} style={{ width: '36px', flex: 'none', fontSize: '13px', fontWeight: 600 }}>{short}</span>
            <select
              aria-label={`${label} opening`}
              value={mode}
              onChange={(e) => changeMode(key, e.target.value)}
              style={selectStyle}
            >
              <option value="open">Open</option>
              <option value="allday">Open 24 hours</option>
              <option value="closed">Closed</option>
            </select>
            {mode === 'open' && (
              <>
                <input
                  type="time"
                  required
                  aria-label={`${label} opens at`}
                  value={day.open}
                  onChange={(e) => setDay(key, { ...day, open: e.target.value })}
                  style={timeInputStyle}
                />
                <span style={{ color: 'var(--text-muted)' }}>–</span>
                <input
                  type="time"
                  required
                  aria-label={`${label} closes at`}
                  value={day.close === '24:00' ? '23:59' : day.close}
                  onChange={(e) => setDay(key, { ...day, close: e.target.value })}
                  style={timeInputStyle}
                />
              </>
            )}
          </div>
        );
      })}
      <button type="button" onClick={copyMondayToWeekdays} className="eco-btn eco-btn-ghost" style={{ marginTop: '6px', fontSize: '12px', padding: '4px 10px' }}>
        Copy Monday to Tuesday–Friday
      </button>
    </div>
  );
}
