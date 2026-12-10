// Demo login: accounts are kept in this browser only (not a real server).
// Passwords are stored as salted PBKDF2 hashes, never as plain text.
const USERS = 'knee.users';
const SESSION = 'knee.currentUser';

const load = () => JSON.parse(localStorage.getItem(USERS) || '{}');
const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function hash(password, salt) {
  if (!crypto.subtle) throw new Error('Open the site on localhost or an https:// address.');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' },
    key,
    256,
  );
  return toHex(bits);
}

export const currentUser = () => localStorage.getItem(SESSION);
export const logout = () => localStorage.removeItem(SESSION);

export async function signup(email, password) {
  const id = email.trim().toLowerCase();
  const users = load();
  if (users[id]) throw new Error('An account with this email already exists.');
  if (password.length < 6) throw new Error('Password must be at least 6 characters.');
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  users[id] = { salt, hash: await hash(password, salt) };
  localStorage.setItem(USERS, JSON.stringify(users));
  localStorage.setItem(SESSION, id);
  return id;
}

export async function login(email, password) {
  const id = email.trim().toLowerCase();
  const user = load()[id];
  if (!user || user.hash !== (await hash(password, user.salt))) {
    throw new Error('Wrong email or password.');
  }
  localStorage.setItem(SESSION, id);
  return id;
}
