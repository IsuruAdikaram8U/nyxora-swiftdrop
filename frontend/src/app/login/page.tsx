'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  Loader2,
  Shield,
  Truck,
  Store,
  User as UserIcon,
  UserPlus,
  AlertCircle,
} from 'lucide-react';
import api from '@/lib/api';
import { authStorage } from '@/lib/auth';
import { GoogleSignInCancelledError, getGoogleClientId, requestGoogleAccessToken } from '@/lib/googleAuth';
import { useToast } from '@/components/layout/ToastContext';

/** auth-service AuthResponse, returned by both /login and /google. */
interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  userId: string;
  email?: string;
  role: string;
  fullName?: string;
}

interface DemoAccount {
  label: string;
  role: string;
  email: string;
  pass: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Platform Admin',
    role: 'ADMIN',
    email: 'admin@swiftdrop.lk',
    pass: 'Admin@SwiftDrop2026!',
    icon: Shield,
    color: 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100',
  },
  {
    label: 'Courier (Kamal)',
    role: 'COURIER',
    email: 'courier.kamal@swiftdrop.lk',
    pass: 'Courier@123',
    icon: Truck,
    color: 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100',
  },
  {
    label: 'Merchant (Daraz)',
    role: 'MERCHANT',
    email: 'merchant.daraz@swiftdrop.lk',
    pass: 'Merchant@123',
    icon: Store,
    color: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100',
  },
  {
    label: 'Retail Customer',
    role: 'CUSTOMER',
    email: 'customer.kasun@swiftdrop.lk',
    pass: 'Customer@123',
    icon: UserIcon,
    color: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
  },
];

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const redirectUrl = searchParams.get('redirect');
  const sessionExpired = searchParams.get('session_expired');

  const handleQuickFill = (acc: DemoAccount) => {
    setEmail(acc.email);
    setPassword(acc.pass);
    setErrorMessage(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setErrorMessage('Please provide both email and password.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      const response = await api.post<AuthResponse>('/api/v1/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });
      completeLogin(response.data, email.trim().toLowerCase());
    } catch (err: unknown) {
      handleAuthError(err, 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  // Shared by password and Google sign-in: store the session and go to the role's home page.
  const completeLogin = (data: AuthResponse, fallbackEmail: string) => {
    const { accessToken, refreshToken, userId, role, fullName } = data;
    const userEmail = data.email || fallbackEmail;

    authStorage.setSession(
      { accessToken, refreshToken },
      {
        userId,
        email: userEmail,
        role,
        fullName: fullName || userEmail,
        status: 'ACTIVE',
      }
    );

    toast.success(`Welcome back, ${fullName || userEmail}!`);

    // 1. Check if an explicit redirect param was provided and role is authorized
    if (redirectUrl) {
      router.push(redirectUrl);
      return;
    }

    // 2. Default landing destination per role
    if (role === 'ROLE_ADMIN') {
      router.push('/admin/pricing');
    } else if (role === 'ROLE_MERCHANT') {
      router.push('/merchant/dashboard');
    } else if (role === 'ROLE_COURIER') {
      router.push('/courier/runsheet');
    } else {
      router.push('/customer/book');
    }
  };

  const handleAuthError = (err: unknown, unauthorizedMessage: string) => {
    const error = err as {
      response?: {
        status: number;
        data?: {
          title?: string;
          detail?: string;
          type?: string;
        };
      };
    };

    const status = error.response?.status;
    const errorData = error.response?.data;
    const detail = errorData?.detail || '';
    const type = errorData?.type || '';
    const title = errorData?.title || '';

    // Account Lifecycle State Interception (403 Forbidden)
    if (status === 403 || type.includes('account-') || title.includes('Account')) {
      if (type.includes('pending-approval') || detail.includes('pending approval')) {
        toast.warning('Account awaiting review');
        router.push('/pending-approval');
        return;
      }

      if (type.includes('account-rejected') || detail.includes('rejected')) {
        toast.error('Account application was rejected');
        const reasonMatch = detail.match(/Reason:\s*(.*)/i);
        const reason = reasonMatch ? reasonMatch[1] : detail;
        router.push(`/rejected?reason=${encodeURIComponent(reason)}`);
        return;
      }

      if (type.includes('account-suspended') || detail.includes('suspended')) {
        toast.error('Account has been suspended');
        router.push('/suspended');
        return;
      }
    }

    const message =
      detail ||
      (status === 401
        ? unauthorizedMessage
        : 'Unable to connect to authentication service. Please ensure services are running.');

    setErrorMessage(message);
    toast.error(message);
  };

  const handleGoogleLogin = async () => {
    const clientId = getGoogleClientId();
    if (!clientId) {
      const message = 'Google sign-in is not configured on this server yet. Please sign in with your email and password.';
      setErrorMessage(message);
      toast.error(message);
      return;
    }

    setGoogleLoading(true);
    setErrorMessage(null);

    let googleToken: string;
    try {
      googleToken = await requestGoogleAccessToken(clientId);
    } catch (err: unknown) {
      setGoogleLoading(false);
      if (err instanceof GoogleSignInCancelledError) return;
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorMessage(message);
      toast.error(message);
      return;
    }

    try {
      const response = await api.post<AuthResponse>('/api/v1/auth/google', { idToken: googleToken });
      completeLogin(response.data, '');
    } catch (err: unknown) {
      handleAuthError(err, 'Google sign-in could not be verified. Please try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        {/* Brand Logo & Name */}
        <Image
          src="/images/swiftdrop-logo.png"
          alt="SwiftDrop logo"
          width={48}
          height={48}
          unoptimized
          className="inline-block w-12 h-12 rounded-xl object-cover shadow-lg shadow-blue-500/25 mb-3"
        />
        <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight">
          Sign In to SwiftDrop
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Parcel Delivery &amp; Courier Logistics Management
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white py-8 px-6 shadow-xl rounded-2xl border border-slate-100 sm:px-10">
          {sessionExpired && (
            <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600" />
              <span>Your session has expired. Please log in again to continue.</span>
            </div>
          )}

          {errorMessage && (
            <div className="mb-5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-600 mt-0.5" />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          )}

          {/* Email / Password Form */}
          <form className="space-y-4" onSubmit={handleLogin}>
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Email Address
              </label>
              <div className="relative rounded-xl shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  required
                  className="block w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative rounded-xl shadow-xs">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="block w-full pl-10 pr-10 py-2.5 border border-slate-200 rounded-xl text-sm placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center py-2.5 px-4 rounded-xl text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-all shadow-md shadow-blue-500/20 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Authenticating...
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 mr-2" />
                  Sign In
                </>
              )}
            </button>
          </form>

          {/* Social Sign-in Divider */}
          <div className="mt-6 relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-3 text-slate-400 font-semibold tracking-wider">
                Or Continue With
              </span>
            </div>
          </div>

          {/* Google OAuth Button */}
          <div className="mt-4">
            <button
              onClick={handleGoogleLogin}
              type="button"
              disabled={googleLoading || loading}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 bg-white hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors shadow-2xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {googleLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
              ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              )}
              <span>{googleLoading ? 'Signing in with Google...' : 'Continue with Google'}</span>
            </button>
          </div>

          {/* Demo credential helper */}
          <div className="mt-8 pt-6 border-t border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Demo Account Credentials
              </span>
              <span className="text-[10px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full font-semibold">
                Fill Form
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => handleQuickFill(acc)}
                    className={`flex items-center gap-2 p-2 rounded-xl text-left border text-xs font-semibold transition-all ${acc.color}`}
                  >
                    <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                    <div className="truncate">
                      <div className="leading-tight">{acc.label}</div>
                      <div className="text-[10px] opacity-75 font-normal truncate">{acc.role}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Registration CTA Card & Public Tracking Link */}
        <div className="mt-5 space-y-3">
          <div className="bg-white px-5 py-4 rounded-2xl border border-slate-200/90 shadow-sm flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-slate-600">
              New to SwiftDrop?
            </span>
            <Link
              href="/register"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-blue-600 bg-blue-50/80 border border-blue-200 hover:bg-blue-600 hover:text-white hover:border-blue-600 shadow-2xs transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>Register</span>
            </Link>
          </div>

          <div className="text-center text-xs text-slate-500">
            Need to verify tracking without logging in?{' '}
            <Link href="/track" className="font-semibold text-blue-600 hover:text-blue-500 underline">
              Track Parcel Publicly
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">Loading login...</div>}>
      <LoginForm />
    </Suspense>
  );
}

