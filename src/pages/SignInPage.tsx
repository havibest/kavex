import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { Brand } from '../components/Brand';
import { Button } from '../components/UI';
import { supabase, supabaseConfigured } from '../lib/supabase';
import { useNotice } from '../app/Notice';

export function SignInPage() {
  const location = useLocation();
  const isSignUp = location.pathname === '/sign-up';
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const notify = useNotice();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) {
      notify('KAVEX authentication is not configured.');
      return;
    }

    const normalizedPhone = phone.replace(/[\s().-]/g, '');
    if (isSignUp) {
      if (fullName.trim().length < 2) {
        notify('Enter your full name.');
        return;
      }
      if (!/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
        notify('Enter your phone number with country code, such as +254700000000.');
        return;
      }
      if (password !== confirmPassword) {
        notify('The passwords do not match.');
        return;
      }
    }

    setBusy(true);
    try {
      const result = isSignUp
        ? await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: {
              data: {
                full_name: fullName.trim(),
                phone_e164: normalizedPhone,
              },
            },
          })
        : await supabase.auth.signInWithPassword({ email: email.trim(), password });

      if (result.error) notify(result.error.message);
      else if (isSignUp) notify('Account created. Check your email to verify your KAVEX account before signing in.');
      else {
        notify('Signed in.');
        navigate('/dashboard');
      }
    } catch {
      notify('Authentication request failed. Try again later.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-nav">
        <Brand to="/" />
        <Link to="/" className="text-link">Back to KAVEX <ArrowRight size={13} /></Link>
      </header>
      <div className="auth-card">
        <div className="auth-emblem"><LockKeyhole size={22} /></div>
        <span className="eyebrow">KAVEX ACCOUNT</span>
        <h1>{isSignUp ? 'Create your KAVEX account.' : 'Sign in securely.'}</h1>
        <p>
          {!supabaseConfigured
            ? 'Authentication is not configured in this build. Account linking is unavailable.'
            : isSignUp
              ? 'Use your real contact details. Email confirmation is required before sign-in.'
              : 'Sign in to KAVEX first. You will connect Deriv through its secure hosted login and consent flow.'}
        </p>
        <form onSubmit={submit}>
          {isSignUp && (
            <label>
              Full name
              <input type="text" required minLength={2} maxLength={120} value={fullName} onChange={event => setFullName(event.target.value)} autoComplete="name" placeholder="Your full name" />
            </label>
          )}
          <label>
            Email address
            <input type="email" required value={email} onChange={event => setEmail(event.target.value)} autoComplete="email" placeholder="you@example.com" />
          </label>
          {isSignUp && (
            <label>
              Phone number
              <input type="tel" required value={phone} onChange={event => setPhone(event.target.value)} autoComplete="tel" placeholder="+254 700 000 000" />
            </label>
          )}
          <label>
            Password
            <input type="password" required minLength={8} value={password} onChange={event => setPassword(event.target.value)} autoComplete={isSignUp ? 'new-password' : 'current-password'} placeholder="At least 8 characters" />
          </label>
          {isSignUp && (
            <label>
              Confirm password
              <input type="password" required minLength={8} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} autoComplete="new-password" placeholder="Enter the password again" />
            </label>
          )}
          <Button className="auth-submit" disabled={busy || !supabaseConfigured}>
            {busy ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in securely'} <ArrowRight size={15} />
          </Button>
        </form>
        <div className="auth-switch">
          {isSignUp ? 'Already have an account?' : 'New to KAVEX?'}{' '}
          <Link to={isSignUp ? '/sign-in' : '/sign-up'}>{isSignUp ? 'Sign in' : 'Create an account'}</Link>
        </div>
      </div>
      <span className="auth-footer">Your KAVEX account is separate. When you link Deriv, Deriv hosts the login or sign-up and consent screens. KAVEX never asks for a Deriv password or PAT.</span>
    </div>
  );
}
