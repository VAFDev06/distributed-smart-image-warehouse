import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Compass,
  Grid2x2,
  Sparkles,
  FolderHeart,
  Activity,
  Shield,
  Sun,
  Moon,
  Menu,
  X,
  Settings,
  LogOut,
  Search,
  ChevronDown,
} from 'lucide-react';
import { Logo } from '../ui/Logo';
import { Button } from '../ui/Button';
import { Dropdown, DropdownItem } from '../ui/Dropdown';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { resolvedTheme, toggleTheme } = useTheme();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const navItems = [
    { to: '/', label: 'Discover', icon: Compass, end: true },
    { to: '/explore', label: 'Explore', icon: Grid2x2 },
    { to: '/search', label: 'Search', icon: Search },
    { to: '/studio', label: 'AI Studio', icon: Sparkles },
    { to: '/library', label: 'My Library', icon: FolderHeart },
    { to: '/activity', label: 'Activity', icon: Activity },
  ];

  if (isAdmin) {
    navItems.push({ to: '/admin', label: 'Admin', icon: Shield });
  }

  const handleLogout = async () => {
    await logout();
    toast.info('You have been signed out.');
    navigate('/');
  };

  const linkClass = ({ isActive }) =>
    `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
        : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-surface-elevated/90 backdrop-blur-md border-b border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between gap-4">
          {/* Left: Brand & Primary Navigation */}
          <div className="flex items-center gap-6 min-w-0">
            <Link to="/" className="shrink-0 focus:outline-none">
              <Logo size="md" />
            </Link>

            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>

          {/* Right: Theme Toggle, Auth & Mobile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {isAuthenticated ? (
              <Dropdown
                trigger={
                  <button
                    type="button"
                    className="inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-xl border border-line bg-surface-elevated hover:bg-surface-subtle transition-colors"
                  >
                    <span className="w-6 h-6 rounded-lg bg-brand-600 text-white text-xs font-bold flex items-center justify-center uppercase">
                      {(user.display_name || user.email || 'U').charAt(0)}
                    </span>
                    <span className="hidden sm:inline text-sm font-medium text-ink max-w-[120px] truncate">
                      {user.display_name}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 text-ink-muted" />
                  </button>
                }
              >
                <div className="px-3.5 py-2.5 border-b border-line">
                  <p className="text-sm font-semibold text-ink truncate">{user.display_name}</p>
                  <p className="text-xs text-ink-muted truncate">{user.email}</p>
                </div>
                <DropdownItem icon={<FolderHeart className="w-4 h-4" />} onClick={() => navigate('/library')}>
                  My Library
                </DropdownItem>
                <DropdownItem icon={<Activity className="w-4 h-4" />} onClick={() => navigate('/activity')}>
                  Generation Activity
                </DropdownItem>
                <DropdownItem icon={<Settings className="w-4 h-4" />} onClick={() => navigate('/settings')}>
                  Account &amp; Settings
                </DropdownItem>
                {isAdmin && (
                  <DropdownItem icon={<Shield className="w-4 h-4" />} onClick={() => navigate('/admin')}>
                    Admin Console
                  </DropdownItem>
                )}
                <div className="my-1 border-t border-line" />
                <DropdownItem icon={<LogOut className="w-4 h-4" />} danger onClick={handleLogout}>
                  Sign out
                </DropdownItem>
              </Dropdown>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => navigate('/login')}>
                  Sign in
                </Button>
                <Button variant="primary" size="sm" onClick={() => navigate('/register')}>
                  Get started
                </Button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden h-9 w-9 inline-flex items-center justify-center rounded-xl text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-line bg-surface-elevated px-4 py-3 space-y-1 animate-fade-in">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium ${
                    isActive
                      ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'text-ink-secondary hover:bg-surface-subtle hover:text-ink'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}

          {!isAuthenticated && (
            <div className="pt-3 mt-2 border-t border-line grid grid-cols-2 gap-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setMobileOpen(false);
                  navigate('/login');
                }}
              >
                Sign in
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  setMobileOpen(false);
                  navigate('/register');
                }}
              >
                Get started
              </Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
