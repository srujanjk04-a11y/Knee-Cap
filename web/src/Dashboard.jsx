import { useEffect, useRef, useState } from 'react';
import { bluetoothSupported, connectBluetooth, connectDemo } from './device.js';
import { addReading, newSession } from './reps.js';
import { KneeGraphic, Chart } from './Graphics.jsx';

const CAL_TEXT = {
  'CAL:WAIT': 'Calibrating... keep your leg straight and still.',
  'CAL:OK': 'Calibrated. Straight leg = 0°.',
};

function beep(audio) {
  if (!audio) return;
  const osc = audio.createOscillator();
  osc.frequency.value = 880;
  osc.connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.2);
}

export default function Dashboard({ user, onLogout }) {
  const historyKey = 'knee.history.' + user;
  const [device, setDevice] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [angle, setAngle] = useState(null);
  const [points, setPoints] = useState([]);
  const [status, setStatus] = useState('');
  const [target, setTarget] = useState(90);
  const [session, setSession] = useState(null);
  const [history, setHistory] = useState(() => JSON.parse(localStorage.getItem(historyKey) || '[]'));

  const deviceRef = useRef(null);
  const sessionRef = useRef(null);
  const targetRef = useRef(target);
  const audioRef = useRef(null);
  targetRef.current = target;

  // Disconnect when leaving the page (log out).
  useEffect(() => () => deviceRef.current?.disconnect(), []);

  function onMessage(msg) {
    if (msg.startsWith('A:')) {
      const value = Number(msg.slice(2));
      if (!Number.isFinite(value)) return;
      setAngle(value);
      setPoints((p) => [...p.slice(-59), value]);
      setStatus((s) => (s.startsWith('Device') || s.startsWith('Connected') || s.startsWith('Calibrating') ? '' : s));
      if (sessionRef.current) {
        const next = addReading(sessionRef.current, value, targetRef.current);
        if (next.reached) beep(audioRef.current);
        sessionRef.current = next;
        setSession(next);
      }
    } else {
      setAngle(null);
      if (msg.startsWith('E:')) setStatus('Device says: ' + msg.slice(2));
      else setStatus(CAL_TEXT[msg] || '');
    }
  }

  function finishSession() {
    const s = sessionRef.current;
    if (!s) return;
    sessionRef.current = null;
    setSession(null);
    if (s.max === 0) return;
    const entry = {
      date: new Date().toISOString(),
      max: s.max,
      reps: s.reps,
      target: targetRef.current,
      demo: !!deviceRef.current?.demo,
    };
    setHistory((h) => {
      const next = [entry, ...h].slice(0, 50);
      localStorage.setItem(historyKey, JSON.stringify(next));
      return next;
    });
  }

  function handleDisconnect() {
    finishSession();
    deviceRef.current = null;
    setDevice(null);
    setAngle(null);
    setStatus('Disconnected.');
  }

  async function connect(demo) {
    setStatus('');
    setConnecting(true);
    try {
      const d = demo ? connectDemo(onMessage) : await connectBluetooth(onMessage, handleDisconnect);
      deviceRef.current = d;
      setDevice(d);
      setPoints([]);
      if (!demo) setStatus('Connected. Keep your leg straight and press Calibrate.');
    } catch (err) {
      // NotFoundError = the user closed the device list.
      if (err.name !== 'NotFoundError') setStatus('Could not connect: ' + err.message);
    }
    setConnecting(false);
  }

  function disconnect() {
    const d = deviceRef.current;
    d.disconnect();
    if (d.demo) handleDisconnect();
  }

  async function calibrate() {
    try {
      setStatus(CAL_TEXT['CAL:WAIT']);
      await deviceRef.current.calibrate();
      if (deviceRef.current?.demo) setStatus(CAL_TEXT['CAL:OK']);
    } catch (err) {
      setStatus('Calibration failed: ' + err.message);
    }
  }

  function startSession() {
    audioRef.current ??= new AudioContext();
    audioRef.current.resume();
    sessionRef.current = newSession();
    setSession(sessionRef.current);
  }

  return (
    <main className="app">
      <header>
        <h1>Smart Knee Cap</h1>
        <div>
          <span className="muted small">{user}</span>
          <button className="link" onClick={onLogout}>Log out</button>
        </div>
      </header>

      <section className="card row">
        <span>
          <span className={device ? 'dot on' : 'dot'} />
          {device ? device.name : 'Not connected'}
        </span>
        {device ? (
          <span className="row">
            <button onClick={calibrate}>Calibrate</button>
            <button className="secondary" onClick={disconnect}>Disconnect</button>
          </span>
        ) : (
          <span className="row">
            <button onClick={() => connect(false)} disabled={!bluetoothSupported() || connecting}>
              {connecting ? 'Connecting...' : 'Connect Knee Cap'}
            </button>
            <button className="secondary" onClick={() => connect(true)} disabled={connecting}>Demo mode</button>
          </span>
        )}
      </section>
      {!bluetoothSupported() && (
        <p className="error">This browser cannot read Bluetooth serial. Use an up-to-date Chrome on Android or a laptop, on localhost or https.</p>
      )}
      {status && <p className="status" role="status">{status}</p>}

      <section className="card live">
        <div>
          <div className="angle">{angle === null ? '--' : angle.toFixed(0)}°</div>
          <div className="muted">Estimated knee angle</div>
        </div>
        <KneeGraphic angle={angle ?? 0} />
      </section>

      <section className="card">
        <Chart points={points} target={target} />
      </section>

      <section className="card">
        <label>
          Target angle: <strong>{target}°</strong>
          <input type="range" min="20" max="140" step="5" value={target} disabled={!!session}
            onChange={(e) => setTarget(Number(e.target.value))} />
        </label>
        {session ? (
          <div className="row">
            <span>Reps: <strong>{session.reps}</strong></span>
            <span>Max: <strong>{session.max.toFixed(0)}°</strong></span>
            <span className="hit">{session.atTarget ? 'Target reached, now straighten' : 'Bend to the target'}</span>
            <button onClick={finishSession}>Stop and save</button>
          </div>
        ) : (
          <button onClick={startSession} disabled={!device}>Start exercise</button>
        )}
      </section>

      <section className="card">
        <h2>History</h2>
        {history.length === 0 ? (
          <p className="muted">No saved sessions yet.</p>
        ) : (
          <table>
            <thead>
              <tr><th>Date</th><th>Target</th><th>Max</th><th>Reps</th></tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.date}>
                  <td>{new Date(h.date).toLocaleString()}{h.demo && ' (demo)'}</td>
                  <td>{h.target}°</td>
                  <td>{h.max.toFixed(0)}°</td>
                  <td>{h.reps}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <p className="muted small">Student prototype. The angle is an estimate, not a medical measurement.</p>
    </main>
  );
}
