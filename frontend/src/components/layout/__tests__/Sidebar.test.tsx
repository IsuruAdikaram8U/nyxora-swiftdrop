import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Sidebar from '../Sidebar';
import type { UserSession } from '@/lib/auth';

const mockUsePathname = vi.fn();
const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname(),
  useRouter: () => ({ push: mockPush }),
}));

vi.mock('next/image', () => ({
  default: ({
    src,
    alt,
    width,
    height,
    className,
  }: React.ImgHTMLAttributes<HTMLImageElement> & { unoptimized?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt ?? ''} width={width} height={height} className={className} />
  ),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('../ToastContext', () => ({
  useToast: () => ({
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

const adminUser: UserSession = {
  userId: 'admin-1',
  email: 'admin@swiftdrop.lk',
  role: 'ROLE_ADMIN',
  fullName: 'System Admin',
  status: 'ACTIVE',
};

describe('Sidebar admin navigation', () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue('/admin/dispatch');
  });

  it('renders all expected admin links for ROLE_ADMIN', () => {
    render(<Sidebar user={adminUser} isOpen={true} onClose={vi.fn()} />);

    const expectedLinks = [
      { name: 'Partner Approvals', href: '/admin/approvals' },
      { name: 'Zones & Pricing Rules', href: '/admin/pricing' },
      { name: 'Dispatch Board', href: '/admin/dispatch' },
      { name: 'Reports & Analytics', href: '/admin/analytics' },
    ];

    for (const item of expectedLinks) {
      const link = screen.getByRole('link', { name: item.name });
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', item.href);
    }

    expect(screen.queryByRole('link', { name: 'Analytics' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reports' })).not.toBeInTheDocument();
  });

  it.each([
    { path: '/admin/dispatch', activeName: 'Dispatch Board' },
    { path: '/admin/dispatch/queue', activeName: 'Dispatch Board' },
    { path: '/admin/analytics', activeName: 'Reports & Analytics' },
    { path: '/admin/approvals', activeName: 'Partner Approvals' },
    { path: '/admin/pricing', activeName: 'Zones & Pricing Rules' },
  ])('highlights "$activeName" when pathname is "$path"', ({ path, activeName }) => {
    mockUsePathname.mockReturnValue(path);
    render(<Sidebar user={adminUser} isOpen={true} onClose={vi.fn()} />);

    const activeLink = screen.getByRole('link', { name: activeName });
    expect(activeLink).toHaveClass('bg-blue-600', 'text-white');

    const allAdminNames = [
      'Partner Approvals',
      'Zones & Pricing Rules',
      'Dispatch Board',
      'Reports & Analytics',
    ];
    for (const name of allAdminNames.filter((n) => n !== activeName)) {
      const inactiveLink = screen.getByRole('link', { name });
      expect(inactiveLink).not.toHaveClass('bg-blue-600');
      expect(inactiveLink).toHaveClass('text-slate-300');
    }
  });

  it.each<{ label: string; user: UserSession | null }>([
    {
      label: 'ROLE_CUSTOMER',
      user: { userId: 'c1', email: 'c@swiftdrop.lk', role: 'ROLE_CUSTOMER', fullName: 'Customer' },
    },
    {
      label: 'ROLE_MERCHANT',
      user: { userId: 'm1', email: 'm@swiftdrop.lk', role: 'ROLE_MERCHANT', fullName: 'Merchant' },
    },
    {
      label: 'ROLE_COURIER',
      user: { userId: 'r1', email: 'r@swiftdrop.lk', role: 'ROLE_COURIER', fullName: 'Courier' },
    },
    { label: 'unauthenticated (null)', user: null },
  ])('does not expose admin links to $label', ({ user }) => {
    mockUsePathname.mockReturnValue('/');
    render(<Sidebar user={user} isOpen={true} onClose={vi.fn()} />);

    expect(screen.queryByRole('link', { name: 'Dispatch Board' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reports & Analytics' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Partner Approvals' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Zones & Pricing Rules' })).not.toBeInTheDocument();
  });
});
