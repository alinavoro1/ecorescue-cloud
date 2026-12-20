// Opening hours as the API stores them: { mon: { open: '08:00', close: '20:00' }, ..., sun: null } (null = closed).
// A day that ends at '24:00' and a next day that starts at '00:00' form one continuous opening.

export const DAYS = [
  { key: 'mon', label: 'Monday', short: 'Mon' },
  { key: 'tue', label: 'Tuesday', short: 'Tue' },
  { key: 'wed', label: 'Wednesday', short: 'Wed' },
  { key: 'thu', label: 'Thursday', short: 'Thu' },
  { key: 'fri', label: 'Friday', short: 'Fri' },
  { key: 'sat', label: 'Saturday', short: 'Sat' },
  { key: 'sun', label: 'Sunday', short: 'Sun' },
];

export const defaultOpeningHours = () => ({
  mon: { open: '08:00', close: '20:00' },
  tue: { open: '08:00', close: '20:00' },
  wed: { open: '08:00', close: '20:00' },
  thu: { open: '08:00', close: '20:00' },
  fri: { open: '08:00', close: '20:00' },
  sat: { open: '09:00', close: '18:00' },
  sun: null,
});

export const isAllDay = (day) => Boolean(day) && day.open === '00:00' && day.close === '24:00';

export const formatDayHours = (day) => {
  if (!day) return 'Closed';
  if (isAllDay(day)) return 'Open 24 hours';
  return `${day.open} – ${day.close}`;
};

// Key of today in the hours object ('mon' ... 'sun')
export const todayKey = () => DAYS[(new Date().getDay() + 6) % 7].key;

// "Open until 20:00", "Open 24 hours", "Closed · opens tomorrow at 08:00"
export const describeOpenStatus = (openStatus) => {
  if (!openStatus) return '';
  if (openStatus.isOpenNow) {
    return openStatus.closesAt ? `Open until ${openStatus.closesAt}` : 'Open 24 hours';
  }
  return openStatus.opensAtLabel ? `Closed · opens ${openStatus.opensAtLabel}` : 'Closed';
};
