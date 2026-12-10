import { useState } from 'react';
import { motion } from 'framer-motion';
import { Trees, Mail, Lock, User, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

interface AuthPageProps {
  onAuth: () => void;
}

export function AuthPage({ onAuth }: AuthPageProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [isResetPassword, setIsResetPassword] = useState(
    new URLSearchParams(window.location.search).get('reset-password') === 'true'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      if (isResetPassword) {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) throw signOutError;
        window.history.replaceState({}, '', '/tree');
        setIsResetPassword(false);
        setIsLogin(true);
        setPassword('');
        setMessage('Password updated. Sign in with your new password.');
      } else if (isForgotPassword) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/tree?reset-password=true`,
        });
        if (error) throw error;
        setMessage('If an account exists for this email, a password reset link is on its way.');
        setIsForgotPassword(false);
      } else if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onAuth();
      } else {
        if (!name.trim() || !birthdate) {
          throw new Error('Name and birthdate are required');
        }
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { name: name.trim(), birthdate },
          },
        });
        if (error) throw error;
        setMessage('Check your email to confirm your account, then sign in.');
        setIsLogin(true);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4" style={{ background: 'var(--gradient-sky)' }}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-primary/20 border border-primary/30 mb-4">
            <Trees className="w-8 h-8 text-primary" />
          </div>
          <h1 className="font-display text-3xl text-foreground">Memory Forest</h1>
          <p className="text-sm text-muted-foreground mt-1">Your memories, growing forever</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4 bg-card/60 backdrop-blur-sm border border-border rounded-2xl p-6">
          <h2 className="font-display text-lg text-foreground text-center">
            {isResetPassword ? 'Choose a New Password' : isForgotPassword ? 'Reset Password' : isLogin ? 'Welcome Back' : 'Create Account'}
          </h2>

          {!isLogin && !isForgotPassword && !isResetPassword && (
            <>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-3 py-2.5 rounded-lg bg-muted border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Birthdate</label>
                <input
                  type="date"
                  value={birthdate}
                  onChange={(e) => setBirthdate(e.target.value)}
                  className="w-full rounded-lg bg-muted border border-border text-sm text-foreground px-3 py-2.5 focus:outline-none focus:ring-1 focus:ring-primary [color-scheme:dark]"
                />
              </div>
            </>
          )}

          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required={!isResetPassword}
              className="w-full pl-10 pr-3 py-2.5 rounded-lg bg-muted border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>

          {!isForgotPassword && <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              type="password"
              placeholder={isResetPassword ? 'New password' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={!isLogin || isResetPassword ? 8 : undefined}
              required
              className="w-full pl-10 pr-3 py-2.5 rounded-lg bg-muted border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>}

          {error && <p className="text-xs text-destructive">{error}</p>}
          {message && <p className="text-xs text-primary">{message}</p>}
          {isLogin && !isResetPassword && !isForgotPassword && (
            <button type="button" onClick={() => { setIsForgotPassword(true); setError(''); setMessage(''); }} className="text-xs text-primary hover:underline self-end">
              Forgot password?
            </button>
          )}

          <motion.button
            type="submit"
            disabled={loading}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.97 }}
            className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {isResetPassword ? 'Update Password' : isForgotPassword ? 'Send Reset Link' : isLogin ? 'Sign In' : 'Create Account'}
          </motion.button>

          <button
            type="button"
            onClick={() => {
              if (isForgotPassword) setIsLogin(true);
              else setIsLogin(!isLogin);
              setIsForgotPassword(false);
              setIsResetPassword(false);
              setError('');
              setMessage('');
            }}
            className="text-xs text-muted-foreground hover:text-foreground text-center"
            hidden={isResetPassword}
          >
            {isForgotPassword ? 'Back to sign in' : isLogin ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
