// Turns one line from the ESP32 into a message for the dashboard (or null to ignore it).
// The ESP32 sends: "CALIBRATION SUCCESSFUL" and "KNEE ANGLE: 1.2 deg"
export function parseLine(line) {
  const angle = line.match(/KNEE\s*ANGLE\s*:\s*(-?\d+(\.\d+)?)/i);
  if (angle) return 'A:' + Math.abs(Number(angle[1]));
  if (/calibration\s+successful/i.test(line)) return 'CAL:OK';
  if (/error|fail|unavailable|not (found|responding|detected)/i.test(line)) return 'E:' + line.trim();
  return null;
}
