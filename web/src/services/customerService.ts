import type {
  CreateCustomerPayload,
  CustomerPaymentItem,
  CustomerProfileResponse,
  CustomerRecord,
  CustomerWorkItem,
  ListCustomersParams,
  ListCustomersResponse,
  PaginatedListResponse,
  UpdateCustomerPayload,
} from '../types/customer.types';
import { apiRequest } from './apiClient';

export const customerService = {
  async list(params: ListCustomersParams = {}): Promise<ListCustomersResponse> {
    const searchParams = new URLSearchParams();
    if (params.search?.trim()) searchParams.set('search', params.search.trim());
    if (params.location?.trim()) searchParams.set('location', params.location.trim());
    if (params.pendingOnly) searchParams.set('pendingOnly', 'true');
    if (params.status) searchParams.set('status', params.status);
    if (params.page) searchParams.set('page', String(params.page));
    if (params.limit) searchParams.set('limit', String(params.limit));

    const query = searchParams.toString();
    const response = await apiRequest<ListCustomersResponse>(
      `/api/customers${query ? `?${query}` : ''}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async create(payload: CreateCustomerPayload): Promise<CustomerRecord> {
    const response = await apiRequest<{ customer: CustomerRecord }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return response.data.customer;
  },

  async getProfile(id: string): Promise<CustomerProfileResponse> {
    const response = await apiRequest<CustomerProfileResponse>(`/api/customers/${id}`, {
      method: 'GET',
    });
    return response.data;
  },

  async update(id: string, payload: UpdateCustomerPayload): Promise<CustomerRecord> {
    const response = await apiRequest<{ customer: CustomerRecord }>(`/api/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return response.data.customer;
  },

  async archive(id: string): Promise<CustomerRecord> {
    const response = await apiRequest<{ customer: CustomerRecord }>(`/api/customers/${id}`, {
      method: 'DELETE',
    });
    return response.data.customer;
  },

  async deletePermanent(id: string, force = false): Promise<{ id: string; customerId: string }> {
    const response = await apiRequest<{ id: string; customerId: string }>(
      `/api/customers/${id}/permanent?force=${force ? 'true' : 'false'}`,
      { method: 'DELETE' }
    );
    return response.data;
  },

  async restore(id: string): Promise<CustomerRecord> {
    return this.update(id, { isArchived: false });
  },

  async getWorks(
    id: string,
    page = 1,
    limit = 10
  ): Promise<PaginatedListResponse<CustomerWorkItem>> {
    const response = await apiRequest<PaginatedListResponse<CustomerWorkItem>>(
      `/api/customers/${id}/works?page=${page}&limit=${limit}`,
      { method: 'GET' }
    );
    return response.data;
  },

  async getPayments(
    id: string,
    page = 1,
    limit = 10
  ): Promise<PaginatedListResponse<CustomerPaymentItem>> {
    const response = await apiRequest<PaginatedListResponse<CustomerPaymentItem>>(
      `/api/customers/${id}/payments?page=${page}&limit=${limit}`,
      { method: 'GET' }
    );
    return response.data;
  },
};
