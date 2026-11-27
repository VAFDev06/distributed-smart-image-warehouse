import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Palette,
  ShieldCheck,
  MonitorSmartphone,
  LogOut,
  Trash2,
  Sun,
  Moon,
  Laptop,
  Lock,
} from 'lucide-react';
import {
  changeAccountPassword,
  fetchSessions,
  revokeSession,
  revokeOtherSessions,
} from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/EmptyState';

export function SettingsPage() {
  const { user, isAuthenticated, loading: authLoading, updateProfile } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();

  // Profile form
  const [displayName, setDisplayName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Security password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Sessions list
  const [sessions, setSessions] = useState([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  useEffect(() => {
    if (user) {
      setDisplayName(user.display_name || '');
    }
  }, [user]);

  const loadSessions = async () => {
    if (!isAuthenticated) return;
    setLoadingSessions(true);
    try {
      const res = await fetchSessions();
      setSessions(res.sessions || []);
    } catch {
      // Ignore
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) loadSessions();
  }, [isAuthenticated]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    if (displayName.trim().length < 2) {
      toast.error('Display name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({ display_name: displayName.trim() });
      toast.success('Profile updated.');
    } catch (err) {
      toast.error(err.message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleThemeSelect = async (nextMode) => {
    setTheme(nextMode);
    if (isAuthenticated) {
      try {
        await updateProfile({ theme: nextMode });
        toast.success(`Theme preference saved (${nextMode}).`);
      } catch {
        // Local theme already applied
      }
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await changeAccountPassword({
        current_password: currentPassword,
        new_password: newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Password updated. Other active sessions were signed out.');
      loadSessions();
    } catch (err) {
      toast.error(err.message || 'Password change failed.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    try {
      await revokeSession(sessionId);
      toast.info('Session revoked.');
      loadSessions();
    } catch (err) {
      toast.error(err.message || 'Could not revoke session.');
    }
  };

  const handleRevokeOthers = async () => {
    try {
      const res = await revokeOtherSessions();
      toast.success(`Signed out ${res.revoked_count || 0} other sessions.`);
      loadSessions();
    } catch (err) {
      toast.error(err.message || 'Failed to sign out other sessions.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div className="pb-5 border-b border-line">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">Account &amp; Settings</h1>
        <p className="text-sm text-ink-secondary mt-1">
          Manage your profile, appearance theme, password security, and active sign-in sessions.
        </p>
      </div>

      {/* Appearance (works for both guests and signed-in users) */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-brand-500" />
          <div>
            <h2 className="text-base font-bold text-ink">Appearance</h2>
            <p className="text-xs text-ink-muted">Choose how Smart Image Warehouse looks on this device.</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { id: 'light', label: 'Light', icon: Sun },
            { id: 'dark', label: 'Dark', icon: Moon },
            { id: 'system', label: 'System', icon: Laptop },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleThemeSelect(opt.id)}
                className={`p-3.5 rounded-xl border text-sm font-semibold flex flex-col items-center gap-2 transition-colors ${
                  active
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                    : 'border-line bg-surface-elevated text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {!authLoading && !isAuthenticated ? (
        <EmptyState
          icon={<Lock className="w-6 h-6" />}
          title="Sign in to manage account security & sessions"
          description="Create an account or sign in to sync your theme preference, update your profile, and view active sessions."
          action={<Button onClick={() => navigate('/login')}>Sign in</Button>}
        />
      ) : (
        user && (
          <>
            {/* Profile */}
            <Card className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <User className="w-5 h-5 text-brand-500" />
                  <div>
                    <h2 className="text-base font-bold text-ink">Profile</h2>
                    <p className="text-xs text-ink-muted">Your account identity across Smart Image Warehouse.</p>
                  </div>
                </div>
                <Badge tone={user.role === 'admin' ? 'brand' : 'neutral'} className="uppercase">
                  {user.role}
                </Badge>
              </div>

              <form onSubmit={handleProfileSave} className="space-y-4">
                <Input label="Email Address" value={user.email} disabled helper="Email cannot be changed." />
                <Input
                  label="Display Name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
                <div className="flex justify-end">
                  <Button type="submit" loading={savingProfile}>
                    Save Profile
                  </Button>
                </div>
              </form>
            </Card>

            {/* Security / Change Password */}
            <Card className="space-y-5">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-brand-500" />
                <div>
                  <h2 className="text-base font-bold text-ink">Security</h2>
                  <p className="text-xs text-ink-muted">
                    Update your password. Must be at least 8 characters with letters and numbers.
                  </p>
                </div>
              </div>

              <form onSubmit={handlePasswordChange} className="space-y-4">
                <Input
                  label="Current Password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="New Password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <Input
                    label="Confirm New Password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={savingPassword}>
                    Update Password
                  </Button>
                </div>
              </form>
            </Card>

            {/* Active Session Management */}
            <Card className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <MonitorSmartphone className="w-5 h-5 text-brand-500" />
                  <div>
                    <h2 className="text-base font-bold text-ink">Active Sessions</h2>
                    <p className="text-xs text-ink-muted">Devices currently signed into your account.</p>
                  </div>
                </div>
                {sessions.length > 1 && (
                  <Button variant="secondary" size="sm" onClick={handleRevokeOthers}>
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out other devices
                  </Button>
                )}
              </div>

              {loadingSessions ? (
                <div className="h-20 rounded-xl bg-surface-subtle animate-pulse" />
              ) : sessions.length === 0 ? (
                <p className="text-sm text-ink-muted">No active sessions found.</p>
              ) : (
                <div className="divide-y divide-line border border-line rounded-xl overflow-hidden">
                  {sessions.map((s) => (
                    <div key={s.id} className="p-3.5 flex items-center justify-between gap-4 bg-surface-elevated">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-ink truncate">
                            {s.user_agent ? s.user_agent.slice(0, 64) : 'Web Session'}
                          </span>
                          {s.is_current && <Badge tone="success">Current</Badge>}
                        </div>
                        <p className="text-xs text-ink-muted font-mono">
                          IP: {s.ip_address || 'unknown'} &middot; Last active:{' '}
                          {new Date(s.last_active_at).toLocaleString()}
                        </p>
                      </div>
                      {!s.is_current && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => handleRevokeSession(s.id)}
                          aria-label="Revoke session"
                        >
                          <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                          Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        )
      )}
    </div>
  );
}
