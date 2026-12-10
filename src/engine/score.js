// Weighted clarity score and traffic light indicator

export function clarity(slots, states) {
  if (!slots || slots.length === 0) return 0;
  const total = slots.reduce((sum, s) => sum + s.weight, 0);
  if (total === 0) return 0;

  const done = slots
    .filter((s) => states[s.id]?.status === 'confirmed')
    .reduce((sum, s) => sum + s.weight, 0);

  return Math.round((done / total) * 100);
}

export function trafficLight(score) {
  if (score >= 75) return 'green';
  if (score >= 40) return 'yellow';
  return 'red';
}
