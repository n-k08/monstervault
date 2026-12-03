import { useState, type FormEvent } from 'react';
import { LockKeyhole, Mail, ShieldCheck, UserRound, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCollection } from '../../context/CollectionContext';

type AccountMode = 'sign-in' | 'sign-up' | 'reset';

interface Props {
  onClose: () => void;
}

export default function AccountModal({ onClose }: Props) {
  const { configured, loading, user, isAdmin, signIn, signUp, signOut, sendPasswordReset, updatePassword } = useAuth();
  const { syncStatus, syncError, retryCloudSync } = useCollection();
  const [mode, setMode] = useState<AccountMode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingPassword, setEditingPassword] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      if (mode === 'sign-in') {
        await signIn(email.trim(), password);
        setMessage('Signed in. Your collection is loading and syncing to your account.');
      } else if (mode === 'sign-up') {
        const result = await signUp(email.trim(), password);
        setMessage(result.confirmationRequired
          ? 'Account created. Check your email to confirm the address, then sign in.'
          : 'Account created and signed in.');
      } else {
        await sendPasswordReset(email.trim());
        setMessage('If an account exists for that address, a password reset email has been sent.');
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Account request failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setError('');
    setSubmitting(true);
    try {
      await signOut();
      setMessage('Signed out. This account’s collection remains saved to its account and private browser cache.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign out.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setSubmitting(true);
    try {
      await updatePassword(password);
      setPassword('');
      setEditingPassword(false);
      setMessage('Password updated.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button
        aria-label="Close account dialog"
        onClick={onClose}
        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-dialog-title"
        className="relative w-full max-w-md rounded-3xl border border-white/10 p-6 shadow-2xl"
        style={{ background: 'var(--bg-card)' }}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"
        >
          <X size={18} />
        </button>

        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#39FF14]/10 text-[#39FF14]">
            {user ? <UserRound size={21} /> : <ShieldCheck size={21} />}
          </div>
          <div>
            <h2 id="account-dialog-title" className="text-lg font-black text-white">
              {user ? 'VAULT ACCOUNT' : mode === 'sign-up' ? 'CREATE ACCOUNT' : mode === 'reset' ? 'RESET PASSWORD' : 'SIGN IN'}
            </h2>
            <p className="text-xs text-gray-400">
              {user ? 'Your collection is linked to your private account.' : 'Keep your collection backed up and synced.'}
            </p>
          </div>
        </div>

        {user ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Signed in as</p>
              <p className="mt-1 break-all text-sm font-semibold text-white">{user.email}</p>
              {isAdmin && (
                <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-[#39FF14]/25 bg-[#39FF14]/10 px-2 py-1 text-[9px] font-black text-[#39FF14]">
                  <ShieldCheck size={11} /> ADMIN
                </span>
              )}
            </div>
            <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3 text-xs">
              <span className="text-gray-400">Cloud backup status: </span>
              <span className={syncStatus === 'error' ? 'font-bold text-red-400' : 'font-bold text-[#39FF14]'}>
                {syncStatus === 'loading' ? 'Loading' : syncStatus === 'syncing' ? 'Syncing' : syncStatus === 'synced' ? 'Synced' : syncStatus === 'error' ? 'Needs attention' : 'Local only'}
              </span>
              {syncError && <p className="mt-2 break-words text-red-300">{syncError}</p>}
            </div>
            {syncStatus === 'error' && (
              <button onClick={retryCloudSync} className="w-full rounded-xl border border-amber-500/30 px-4 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/10">
                RETRY CLOUD SYNC
              </button>
            )}
            {editingPassword ? (
              <form onSubmit={handleUpdatePassword} className="space-y-2">
                <input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  placeholder="New password (at least 8 characters)"
                  className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none placeholder:text-gray-600"
                />
                <button disabled={submitting} className="w-full rounded-xl bg-[#39FF14] px-4 py-2.5 text-xs font-black text-black disabled:opacity-50">
                  UPDATE PASSWORD
                </button>
              </form>
            ) : (
              <button onClick={() => { setEditingPassword(true); setMessage(''); setError(''); }} className="w-full rounded-xl border border-white/10 px-4 py-2.5 text-xs font-bold text-gray-300 hover:bg-white/[0.06]">
                CHANGE PASSWORD
              </button>
            )}
            {message && <p role="status" className="text-xs text-[#39FF14]">{message}</p>}
            {error && <p role="alert" className="text-xs text-red-400">{error}</p>}
            <button
              onClick={handleSignOut}
              disabled={submitting}
              className="w-full rounded-xl border border-white/10 px-4 py-3 text-xs font-black text-white hover:bg-white/[0.06] disabled:opacity-50"
            >
              {submitting ? 'PLEASE WAIT…' : 'SIGN OUT'}
            </button>
          </div>
        ) : !configured ? (
          <div className="space-y-3">
            <p className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3 text-xs leading-relaxed text-amber-100">
              Account sign-in is not configured yet. Add your Supabase project URL and public anon key to a local
              <code className="mx-1 rounded bg-black/30 px-1">.env</code>
              file, run the SQL setup in
              <code className="mx-1 rounded bg-black/30 px-1">supabase/schema.sql</code>,
              then restart the app. Do not put a service-role key in the browser app.
            </p>
            <p className="text-[11px] leading-relaxed text-gray-400">
              Your collection still works locally. Once Supabase is configured, signing in imports the existing local
              collection into the first account used on this browser.
            </p>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="space-y-3">
              <label className="block space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Email</span>
                <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3">
                  <Mail size={15} className="text-gray-500" />
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                    className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-gray-600"
                    placeholder="you@example.com"
                  />
                </span>
              </label>
              {mode !== 'reset' && (
                <label className="block space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Password</span>
                  <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 px-3">
                    <LockKeyhole size={15} className="text-gray-500" />
                    <input
                      type="password"
                      autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                      minLength={8}
                      required
                      value={password}
                      onChange={event => setPassword(event.target.value)}
                      className="min-w-0 flex-1 bg-transparent py-3 text-sm text-white outline-none placeholder:text-gray-600"
                      placeholder={mode === 'sign-up' ? 'At least 8 characters' : 'Your password'}
                    />
                  </span>
                </label>
              )}
              {message && <p role="status" className="text-xs text-[#39FF14]">{message}</p>}
              {error && <p role="alert" className="break-words text-xs text-red-400">{error}</p>}
              <button
                type="submit"
                disabled={submitting || loading}
                className="w-full rounded-xl bg-[#39FF14] px-4 py-3 text-xs font-black text-black transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? 'PLEASE WAIT…' : mode === 'sign-up' ? 'CREATE ACCOUNT' : mode === 'reset' ? 'SEND RESET EMAIL' : 'SIGN IN'}
              </button>
            </form>

            <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[11px]">
              {mode !== 'sign-in' && (
                <button onClick={() => { setMode('sign-in'); setError(''); setMessage(''); }} className="text-gray-400 hover:text-white">
                  Back to sign in
                </button>
              )}
              {mode === 'sign-in' && (
                <>
                  <button onClick={() => { setMode('sign-up'); setError(''); setMessage(''); }} className="font-bold text-[#39FF14] hover:underline">
                    Create an account
                  </button>
                  <button onClick={() => { setMode('reset'); setError(''); setMessage(''); }} className="text-gray-400 hover:text-white">
                    Forgot password?
                  </button>
                </>
              )}
            </div>
            <p className="mt-4 text-center text-[10px] leading-relaxed text-gray-500">
              Your account’s collection is protected by Supabase authentication and row-level security.
              Keep your password private.
            </p>
          </>
        )}
      </section>
    </div>
  );
}
