const { addMinutesHHMM, timeInZone } = require('../../utils/time');

test('Zeitberechnung berücksichtigt Tageswechsel', () => {
  expect(addMinutesHHMM('23:50', 20)).toBe('00:10');
});

test('Neuverteilungszeit berücksichtigt Zeitzone und Sommerzeit', () => {
  expect(timeInZone(new Date('2026-01-15T12:00:00Z'), 'Europe/Berlin')).toBe('13:00');
  expect(timeInZone(new Date('2026-07-15T12:00:00Z'), 'Europe/Berlin')).toBe('14:00');
  expect(timeInZone(new Date('2026-07-15T12:00:00Z'), 'UTC')).toBe('12:00');
});
