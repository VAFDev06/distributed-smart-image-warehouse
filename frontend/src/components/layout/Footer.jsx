import React from 'react';
import { Link } from 'react-router-dom';
import { Logo } from '../ui/Logo';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-line bg-surface-elevated mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <Logo size="sm" />
            <p className="text-sm text-ink-secondary max-w-md leading-relaxed">
              An intelligent AI image generation, CLIP semantic discovery, and centralized digital asset management
              platform built for fast creative workflows.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">Platform</h3>
            <ul className="space-y-2 text-sm text-ink-secondary">
              <li>
                <Link to="/explore" className="hover:text-ink transition-colors">
                  Explore Gallery
                </Link>
              </li>
              <li>
                <Link to="/search" className="hover:text-ink transition-colors">
                  Semantic Search
                </Link>
              </li>
              <li>
                <Link to="/studio" className="hover:text-ink transition-colors">
                  AI Studio
                </Link>
              </li>
              <li>
                <Link to="/activity" className="hover:text-ink transition-colors">
                  Generation Activity
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-3">Workspace</h3>
            <ul className="space-y-2 text-sm text-ink-secondary">
              <li>
                <Link to="/library" className="hover:text-ink transition-colors">
                  My Library
                </Link>
              </li>
              <li>
                <Link to="/settings" className="hover:text-ink transition-colors">
                  Account &amp; Settings
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-ink transition-colors">
                  Sign in
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-ink-muted">
          <p>&copy; {year} Smart Image Warehouse. All rights reserved.</p>
          <p>CLIP Vector Discovery &middot; Distributed AI Rendering &middot; Object Storage</p>
        </div>
      </div>
    </footer>
  );
}
