import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Calendar, Hash, X } from 'lucide-react';
import { ApiClientError } from '../../services/apiClient';
import { customerService } from '../../services/customerService';
import type { CustomerRecord } from '../../types/customer.types';
import { formatDate } from '../../utils/formatters';

interface CustomerFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialCustomer?: CustomerRecord | null;
  onClose: () => void;
  onSaved: (customer: CustomerRecord) => void;
}

const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

function countDigits(value: string): number {
  return value.replace(/\D/g, '').length;
}

export function CustomerFormModal({
  isOpen,
  mode,
  initialCustomer,
  onClose,
  onSaved,
}: CustomerFormModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [email, setEmail] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);

    if (mode === 'edit' && initialCustomer) {
      setName(initialCustomer.name);
      setPhone(initialCustomer.phone);
      setAlternatePhone(initialCustomer.alternatePhone ?? '');
      setEmail(initialCustomer.email ?? '');
      setLocation(initialCustomer.location ?? '');
      setAddress(initialCustomer.address);
      setNotes(initialCustomer.notes ?? '');
    } else {
      setName('');
      setPhone('');
      setAlternatePhone('');
      setEmail('');
      setLocation('');
      setAddress('');
      setNotes('');
    }
  }, [isOpen, mode, initialCustomer]);

  if (!isOpen) {
    return null;
  }

  function validateForm(): string | null {
    if (name.trim().length < 2) {
      return 'Full name must be at least 2 characters.';
    }
    if (!PHONE_REGEX.test(phone.trim()) || countDigits(phone) < 7 || countDigits(phone) > 15) {
      return 'Please enter a valid primary phone number (7 to 15 digits).';
    }
    if (alternatePhone.trim()) {
      if (
        !PHONE_REGEX.test(alternatePhone.trim()) ||
        countDigits(alternatePhone) < 7 ||
        countDigits(alternatePhone) > 15
      ) {
        return 'Alternate phone number must contain 7 to 15 digits.';
      }
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'Please enter a valid email address.';
    }
    if (location.trim().length < 2) {
      return 'Place / location is required (at least 2 characters).';
    }
    if (address.trim().length < 3) {
      return 'Full address is required (at least 3 characters).';
    }
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim(),
        email: email.trim(),
        location: location.trim(),
        address: address.trim(),
        notes: notes.trim(),
      };

      const saved =
        mode === 'create'
          ? await customerService.create(payload)
          : await customerService.update(initialCustomer!._id, payload);

      onSaved(saved);
    } catch (error) {
      if (error instanceof ApiClientError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Failed to save customer record. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 px-6 py-4">
          <div>
            <h2 id="customer-modal-title" className="text-lg font-bold text-white">
              {mode === 'create' ? 'Register New Customer' : 'Edit Customer Details'}
            </h2>
            <p className="text-xs text-zinc-400">
              {mode === 'create'
                ? 'Customer ID and registration date are assigned automatically.'
                : `Updating profile for ${initialCustomer?.customerId ?? ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-yellow-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
          {/* Auto-generated metadata strip */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-yellow-400/25 bg-yellow-400/5 p-3.5 sm:grid-cols-2">
            <div className="flex items-center gap-2.5">
              <Hash className="h-4 w-4 text-yellow-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  Customer ID
                </p>
                <p className="font-mono text-xs font-bold text-yellow-300">
                  {mode === 'edit' && initialCustomer
                    ? initialCustomer.customerId
                    : 'Auto-generated (CUST-XXXX)'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-yellow-400" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  Registration Date
                </p>
                <p className="text-xs font-semibold text-white">
                  {mode === 'edit' && initialCustomer
                    ? formatDate(initialCustomer.registrationDate || initialCustomer.createdAt)
                    : formatDate(new Date())}
                </p>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="cust-name" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Full Name <span className="text-rose-400">*</span>
              </label>
              <input
                id="cust-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Kumar"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
              />
            </div>

            <div>
              <label htmlFor="cust-phone" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Phone Number <span className="text-rose-400">*</span>
              </label>
              <input
                id="cust-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 9876543210"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
              />
            </div>

            <div>
              <label
                htmlFor="cust-alt-phone"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Alternate Phone <span className="text-xs text-zinc-500">(Optional)</span>
              </label>
              <input
                id="cust-alt-phone"
                type="tel"
                value={alternatePhone}
                onChange={(e) => setAlternatePhone(e.target.value)}
                placeholder="e.g. 9811122233"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
              />
            </div>

            <div>
              <label
                htmlFor="cust-location"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Place / Location <span className="text-rose-400">*</span>
              </label>
              <input
                id="cust-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Indiranagar, Kozhikode"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
              />
            </div>

            <div>
              <label htmlFor="cust-email" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Email <span className="text-xs text-zinc-500">(Optional)</span>
              </label>
              <input
                id="cust-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. customer@example.com"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="cust-address"
                className="mb-1.5 block text-sm font-medium text-zinc-300"
              >
                Full Address <span className="text-rose-400">*</span>
              </label>
              <textarea
                id="cust-address"
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House/Building name, street, landmark..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cust-notes" className="mb-1.5 block text-sm font-medium text-zinc-300">
                Notes <span className="text-xs text-zinc-500">(Optional)</span>
              </label>
              <textarea
                id="cust-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Wiring preferences, meter details, access instructions..."
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-400/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-4 py-2 text-sm font-semibold text-zinc-300 hover:bg-zinc-800 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-yellow-400 px-5 py-2 text-sm font-bold text-zinc-950 transition hover:bg-yellow-300 disabled:opacity-60"
            >
              {isSubmitting
                ? 'Saving...'
                : mode === 'create'
                  ? 'Register Customer'
                  : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
