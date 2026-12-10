export function KneeGraphic({ angle }) {
  const rad = (angle * Math.PI) / 180;
  // Side view: the thigh is fixed, the shin swings by the knee angle.
  const foot = { x: 100 - 80 * Math.sin(rad), y: 90 + 80 * Math.cos(rad) };
  return (
    <svg viewBox="0 0 200 180" className="knee" role="img" aria-label={`Leg bent ${Math.round(angle)} degrees`}>
      <line x1="100" y1="10" x2="100" y2="90" />
      <line x1="100" y1="90" x2={foot.x} y2={foot.y} />
      <circle cx="100" cy="90" r="9" />
    </svg>
  );
}

export function Chart({ points, target }) {
  const y = (v) => 100 - (Math.min(v, 150) / 150) * 100;
  const line = points.map((v, i) => `${(i / 59) * 300},${y(v)}`).join(' ');
  return (
    <>
      <svg viewBox="0 0 300 100" preserveAspectRatio="none" className="chart" role="img" aria-label="Recent angle readings">
        <line className="target" x1="0" x2="300" y1={y(target)} y2={y(target)} />
        <polyline points={line} />
      </svg>
      <div className="muted small">Recent readings, 0 to 150°. Dashed line = target.</div>
    </>
  );
}
