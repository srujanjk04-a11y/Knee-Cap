import { useState } from 'react';
import { login, signup } from './auth.js';

export default function Login({ onLogin }) {
  const [isNew, setIsNew] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      onLogin(await (isNew ? signup : login)(email, password));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="card" onSubmit={submit}>
        <h1>Smart Knee Cap</h1>
        <p className="muted">{isNew ? 'Create your account' : 'Log in to see your knee angle'}</p>
        <label>
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input
            type="password"
            required
            autoComplete={isNew ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{isNew ? 'Sign up' : 'Log in'}</button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setIsNew(!isNew);
            setError('');
          }}
        >
          {isNew ? 'I already have an account' : 'Create a new account'}
        </button>
        <p className="muted small">Demo login: the account is saved only on this device.</p>
      </form>
    </main>
  );
}
