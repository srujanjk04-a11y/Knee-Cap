import { useState } from 'react';
import { currentUser, logout } from './auth.js';
import Login from './Login.jsx';
import Dashboard from './Dashboard.jsx';

export default function App() {
  const [user, setUser] = useState(currentUser);

  if (!user) return <Login onLogin={setUser} />;
  return (
    <Dashboard
      key={user}
      user={user}
      onLogout={() => {
        logout();
        setUser(null);
      }}
    />
  );
}
