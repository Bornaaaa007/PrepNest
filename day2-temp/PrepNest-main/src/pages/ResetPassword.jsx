import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setError(`${error.message}. If your reset link has expired, request a new one.`);
      setSaving(false);
      return;
    }

    await supabase.auth.signOut();
    navigate('/login', { replace: true });
  }

  return (
    <form onSubmit={handleSubmit}>
      <h1>Set a new password</h1>
      <label htmlFor="new-password">New password</label>
      <input
        id="new-password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <button type="submit" disabled={saving}>
        {saving ? 'Saving…' : 'Save password'}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}