import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import MerchantRegistrationPage from '../page';

vi.mock('@/lib/api', () => ({
  default: { post: vi.fn() },
}));

vi.mock('@/components/layout/ToastContext', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
  }),
}));

const post = vi.mocked(api.post);

const fillForm = (password = 'StrongPass123!', confirmPassword = password) => {
  fireEvent.change(screen.getByLabelText('Contact person’s full name'), { target: { value: 'Nadeesha Perera' } });
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'owner@example.com' } });
  fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+94771234567' } });
  fireEvent.change(screen.getByLabelText('Business name'), { target: { value: 'Island Goods (Pvt) Ltd' } });
  fireEvent.change(screen.getByLabelText('Business registration number'), { target: { value: 'PV-2026-001' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: confirmPassword } });
};

describe('Merchant registration page', () => {
  beforeEach(() => {
    post.mockReset();
  });

  it('renders the registration fields and login links', () => {
    render(<MerchantRegistrationPage />);

    expect(screen.getByRole('heading', { name: 'Register your business' })).toBeInTheDocument();
    expect(screen.getByLabelText('Contact person’s full name')).toBeInTheDocument();
    expect(screen.getByLabelText('Business registration number')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/login');
  });

  it('blocks mismatched passwords before calling the registration API', async () => {
    render(<MerchantRegistrationPage />);
    fillForm('StrongPass123!', 'DifferentPass123!');

    fireEvent.click(screen.getByRole('button', { name: 'Submit merchant application' }));

    expect(await screen.findByText('Passwords must match.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('submits the backend contract and shows the pending approval confirmation', async () => {
    post.mockResolvedValue({ data: { status: 'PENDING_APPROVAL' } } as never);
    render(<MerchantRegistrationPage />);
    fillForm();

    fireEvent.click(screen.getByRole('button', { name: 'Submit merchant application' }));

    await screen.findByText('Your merchant application has been submitted and is awaiting administrator approval.');
    expect(post).toHaveBeenCalledWith('/api/v1/auth/register/merchant', {
      fullName: 'Nadeesha Perera',
      email: 'owner@example.com',
      password: 'StrongPass123!',
      phoneNumber: '+94771234567',
      businessName: 'Island Goods (Pvt) Ltd',
      registrationNumber: 'PV-2026-001',
    });
    expect(post.mock.calls[0][1]).not.toHaveProperty('confirmPassword');
  });

  it('surfaces duplicate-account errors returned by the backend', async () => {
    post.mockRejectedValue({
      response: {
        status: 409,
        data: {
          title: 'Email Already Registered',
          detail: 'An account with email owner@example.com already exists.',
        },
      },
    });
    render(<MerchantRegistrationPage />);
    fillForm();

    fireEvent.click(screen.getByRole('button', { name: 'Submit merchant application' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('An account with email owner@example.com already exists.');
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  });

  it('submits a courier application through the existing courier endpoint', async () => {
    post.mockResolvedValue({ data: { status: 'PENDING_APPROVAL' } } as never);
    render(<MerchantRegistrationPage />);

    fireEvent.click(screen.getByRole('button', { name: /CourierDelivery driver/ }));
    fireEvent.change(screen.getByLabelText('Contact person’s full name'), { target: { value: 'Kamal Silva' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'courier@example.com' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+94770000001' } });
    fireEvent.change(screen.getByLabelText('Vehicle type'), { target: { value: 'MOTORCYCLE' } });
    fireEvent.change(screen.getByLabelText('Vehicle license plate number'), { target: { value: 'WP-CA-1234' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'StrongPass123!' } });

    fireEvent.click(screen.getByRole('button', { name: 'Submit courier application' }));

    await screen.findByText('Your courier application has been submitted and is awaiting administrator approval.');
    expect(post).toHaveBeenCalledWith('/api/v1/auth/register/courier', {
      fullName: 'Kamal Silva',
      email: 'courier@example.com',
      password: 'StrongPass123!',
      phoneNumber: '+94770000001',
      vehicleType: 'MOTORCYCLE',
      licensePlate: 'WP-CA-1234',
    });
  });

  it('submits a customer registration without partner-only fields', async () => {
    post.mockResolvedValue({ data: { role: 'ROLE_CUSTOMER' } } as never);
    render(<MerchantRegistrationPage />);

    fireEvent.click(screen.getByRole('button', { name: /CustomerParcel sender/ }));
    fireEvent.change(screen.getByLabelText('Contact person’s full name'), { target: { value: 'Nadeesha Perera' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'customer@example.com' } });
    fireEvent.change(screen.getByLabelText('Phone number'), { target: { value: '+94770000002' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass123!' } });
    fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'StrongPass123!' } });

    fireEvent.click(screen.getByRole('button', { name: 'Create customer account' }));

    await screen.findByText('Your customer account has been created. You can now sign in.');
    expect(post).toHaveBeenCalledWith('/api/v1/auth/register/customer', {
      fullName: 'Nadeesha Perera',
      email: 'customer@example.com',
      password: 'StrongPass123!',
      phoneNumber: '+94770000002',
    });
  });

  it('rejects phone numbers exceeding 10 local digits and shows an immediate inline error', async () => {
    render(<MerchantRegistrationPage />);
    fillForm();

    fireEvent.change(screen.getByLabelText('Phone number'), {
      target: { value: '077123456789' },
    });

    expect(
      await screen.findByText('Phone number cannot exceed 10 digits (e.g. 0771234567).')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Submit merchant application' }));
    expect(post).not.toHaveBeenCalled();
  });

  it('rejects digits-only full names and weak passwords lacking complexity', async () => {
    render(<MerchantRegistrationPage />);
    fillForm('weakpassword', 'weakpassword');
    fireEvent.change(screen.getByLabelText('Contact person’s full name'), {
      target: { value: '123456' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Submit merchant application' }));

    expect(
      await screen.findByText(
        'Full name must contain valid letters (numbers-only or symbols are not allowed).'
      )
    ).toBeInTheDocument();
    expect(
      await screen.findByText(
        'Password must include uppercase, lowercase, a number, and a special character.'
      )
    ).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});
