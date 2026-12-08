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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="customer-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="customer-modal-title" className="text-lg font-bold text-navy-900">
              {mode === 'create' ? 'Register New Customer' : 'Edit Customer Details'}
            </h2>
            <p className="text-xs text-slate-500">
              {mode === 'create'
                ? 'Customer ID and registration date are assigned automatically.'
                : `Updating profile for ${initialCustomer?.customerId ?? ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6" noValidate>
          {/* Auto-generated metadata strip */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-navy-100 bg-navy-50/70 p-3.5 sm:grid-cols-2">
            <div className="flex items-center gap-2.5">
              <Hash className="h-4 w-4 text-navy-700" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Customer ID
                </p>
                <p className="font-mono text-xs font-bold text-navy-900">
                  {mode === 'edit' && initialCustomer
                    ? initialCustomer.customerId
                    : 'Auto-generated (CUST-XXXX)'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <Calendar className="h-4 w-4 text-navy-700" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Registration Date
                </p>
                <p className="text-xs font-semibold text-navy-900">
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
              className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="cust-name" className="mb-1.5 block text-sm font-medium text-slate-700">
                Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="cust-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rajesh Kumar"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
              />
            </div>

            <div>
              <label htmlFor="cust-phone" className="mb-1.5 block text-sm font-medium text-slate-700">
                Phone Number <span className="text-rose-600">*</span>
              </label>
              <input
                id="cust-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +91 9876543210"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
              />
            </div>

            <div>
              <label
                htmlFor="cust-alt-phone"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Alternate Phone <span className="text-xs text-slate-400">(Optional)</span>
              </label>
              <input
                id="cust-alt-phone"
                type="tel"
                value={alternatePhone}
                onChange={(e) => setAlternatePhone(e.target.value)}
                placeholder="e.g. 9811122233"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
              />
            </div>

            <div>
              <label
                htmlFor="cust-location"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Place / Location <span className="text-rose-600">*</span>
              </label>
              <input
                id="cust-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Indiranagar, Kozhikode"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
              />
            </div>

            <div>
              <label htmlFor="cust-email" className="mb-1.5 block text-sm font-medium text-slate-700">
                Email <span className="text-xs text-slate-400">(Optional)</span>
              </label>
              <input
                id="cust-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. customer@example.com"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="cust-address"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Full Address <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="cust-address"
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House/Building name, street, landmark..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cust-notes" className="mb-1.5 block text-sm font-medium text-slate-700">
                Notes <span className="text-xs text-slate-400">(Optional)</span>
              </label>
              <textarea
                id="cust-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Wiring preferences, meter details, access instructions..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-navy-700/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-800 px-5 py-2 text-sm font-semibold text-white transition hover:bg-navy-900 disabled:opacity-60"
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
