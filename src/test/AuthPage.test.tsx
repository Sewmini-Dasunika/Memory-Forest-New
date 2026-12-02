import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth },
}));

import { AuthPage } from '@/components/AuthPage';

describe('AuthPage password recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState({}, '', '/tree');
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    auth.updateUser.mockResolvedValue({ error: null });
    auth.signOut.mockResolvedValue({ error: null });
  });

  it('sends a reset link with a callback to the password reset route', async () => {
    render(<AuthPage onAuth={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Forgot password?' }));
    fireEvent.change(screen.getByPlaceholderText('Email'), { target: { value: 'user@example.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send Reset Link' }));

    await waitFor(() => expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(
      'user@example.test',
      { redirectTo: `${window.location.origin}/tree?reset-password=true` },
    ));
    expect(await screen.findByText(/reset link is on its way/)).toBeInTheDocument();
  });

  it('updates the password from a recovery session and returns to sign in', async () => {
    window.history.replaceState({}, '', '/tree?reset-password=true');
    render(<AuthPage onAuth={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText('New password'), { target: { value: 'new-password-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }));

    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: 'new-password-123' }));
    expect(auth.signOut).toHaveBeenCalled();
    expect(await screen.findByText('Password updated. Sign in with your new password.')).toBeInTheDocument();
    expect(window.location.search).toBe('');
  });
});
