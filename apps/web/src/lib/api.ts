import type {
  ActivityItem,
  AuthOptions,
  AuthResponse,
  BalanceExplanationResponse,
  CreateExpenseRequest,
  CreateSettlementRequest,
  ExpenseDraftResponse,
  ExpenseDetail,
  GroupDetail,
  HomeResponse,
  InviteView,
  MeResponse,
  PhotoResponse,
  PixResponse,
  ReceiptExtractionResponse,
  ReminderResponse,
  ShoppingListResponse,
  UpdateGroupRequest,
  UpdateMeRequest,
} from '@rachadinha/shared';

/** Error with the friendly pt-BR message the API sent. */
export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, options: { method?: string; json?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? (options.json !== undefined ? 'POST' : 'GET'),
      headers: options.json !== undefined ? { 'content-type': 'application/json' } : undefined,
      body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiFailure('Sem internet agora. Confira a conexão e tente de novo.', 'offline', 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiFailure(data.message ?? 'Algo deu errado. Tente de novo.', data.code ?? 'unknown', response.status);
  return data as T;
}

async function upload<T>(path: string, body: FormData, method = 'POST'): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { method, body, credentials: 'same-origin' });
  } catch {
    throw new ApiFailure('Sem internet agora. Confira a conexão e tente de novo.', 'offline', 0);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiFailure(data.message ?? 'Algo deu errado. Tente de novo.', data.code ?? 'unknown', response.status);
  return data as T;
}

function photoForm(photo: Blob) {
  const form = new FormData();
  form.set('file', photo, photo.type === 'image/webp' ? 'foto.webp' : 'foto.jpg');
  return form;
}

/** Every call the screens make, in one place. */
export const api = {
  me: () => request<MeResponse>('/me'),
  authOptions: () => request<AuthOptions>('/auth/options'),
  signup: (name: string, email: string, password: string) => request<AuthResponse>('/auth/signup', { json: { name, email, password } }),
  login: (email: string, password: string) => request<AuthResponse>('/auth/login', { json: { email, password } }),
  changePassword: (currentPassword: string | undefined, newPassword: string) => request<MeResponse>('/auth/password', { json: { currentPassword, newPassword } }),
  /** Full-page redirect to Google; comes back to `next`. */
  googleUrl: (next: string) => `/api/auth/google?depois=${encodeURIComponent(next)}`,
  logout: () => request('/auth/logout', { json: {} }),
  updateMe: (changes: UpdateMeRequest) => request<MeResponse>('/me', { method: 'PATCH', json: changes }),
  setGuestPassword: (password: string) => request('/guest-password', { json: { password } }),

  home: () => request<HomeResponse>('/home'),
  activity: () => request<ActivityItem[]>('/activity'),
  createGroup: (name: string, memberNames: string[]) => request<{ id: number }>('/groups', { json: { name, memberNames } }),
  group: (id: number) => request<GroupDetail>(`/groups/${id}`),
  updateGroup: (id: number, changes: UpdateGroupRequest) => request(`/groups/${id}`, { method: 'PATCH', json: changes }),
  setGroupPhoto: (id: number, photo: Blob) => upload<PhotoResponse>(`/groups/${id}/photo`, photoForm(photo), 'PUT'),
  removeGroupPhoto: (id: number) => request<PhotoResponse>(`/groups/${id}/photo`, { method: 'DELETE' }),
  setMyPhoto: (photo: Blob) => upload<MeResponse>('/me/photo', photoForm(photo), 'PUT'),
  removeMyPhoto: () => request<MeResponse>('/me/photo', { method: 'DELETE' }),
  deleteGroup: (id: number) => request(`/groups/${id}`, { method: 'DELETE' }),
  leaveGroup: (id: number) => request(`/groups/${id}/leave`, { json: {} }),
  shopping: (id: number) => request<ShoppingListResponse>(`/groups/${id}/shopping`),
  addShoppingItem: (id: number, name: string) => request<ShoppingListResponse>(`/groups/${id}/shopping`, { json: { name } }),
  markShoppingItem: (id: number, itemId: number, bought: boolean) => request<ShoppingListResponse>(`/groups/${id}/shopping/${itemId}`, { method: 'PATCH', json: { bought } }),
  removeShoppingItem: (id: number, itemId: number) => request<ShoppingListResponse>(`/groups/${id}/shopping/${itemId}`, { method: 'DELETE' }),
  clearBoughtItems: (id: number) => request<ShoppingListResponse>(`/groups/${id}/shopping/clear-bought`, { json: {} }),
  addMember: (id: number, name: string) => request<{ id: number }>(`/groups/${id}/members`, { json: { name } }),

  createExpense: (groupId: number, body: CreateExpenseRequest) => request<{ id: number }>(`/groups/${groupId}/expenses`, { json: body }),
  draftExpense: (groupId: number, text: string) => request<ExpenseDraftResponse>(`/groups/${groupId}/expenses/draft`, { json: { text } }),
  explainBalance: (groupId: number) => request<BalanceExplanationResponse>(`/groups/${groupId}/balance/explanation`, { json: {} }),
  expense: (groupId: number, expenseId: number) => request<ExpenseDetail>(`/groups/${groupId}/expenses/${expenseId}`),
  updateExpense: (groupId: number, expenseId: number, body: CreateExpenseRequest) =>
    request(`/groups/${groupId}/expenses/${expenseId}`, { method: 'PATCH', json: body }),
  deleteExpense: (groupId: number, expenseId: number) => request(`/groups/${groupId}/expenses/${expenseId}`, { method: 'DELETE' }),
  comment: (groupId: number, expenseId: number, body: string) => request(`/groups/${groupId}/expenses/${expenseId}/comments`, { json: { body } }),

  settle: (groupId: number, body: CreateSettlementRequest) => request(`/groups/${groupId}/settlements`, { json: body }),
  pix: (groupId: number, toMemberId: number, amountCents: number) => request<PixResponse>(`/groups/${groupId}/pix?to=${toMemberId}&amount=${amountCents}`),
  reminder: (groupId: number, targetMemberId: number) => request<ReminderResponse>(`/groups/${groupId}/reminders`, { json: { targetMemberId } }),
  notificationConfig: () => request<{ vapidPublicKey: string; pushEnabled: boolean; emailEnabled: boolean }>('/notifications/config'),
  subscribePush: (subscription: PushSubscriptionJSON) => request('/notifications/subscriptions', { json: subscription }),
  unsubscribePush: (endpoint: string) => request('/notifications/subscriptions', { method: 'DELETE', json: { endpoint } }),
  extractReceipt: (groupId: number, file: File, details: Blob[] = []) => {
    const form = new FormData();
    form.set('file', file);
    details.forEach((detail, index) => form.append('details', detail, `receipt-detail-${index + 1}.jpg`));
    return upload<ReceiptExtractionResponse>(`/groups/${groupId}/receipts/extract`, form);
  },
  deleteReceipt: (groupId: number, receiptId: string) => request(`/groups/${groupId}/receipts/${receiptId}`, { method: 'DELETE' }),
  receiptImageUrl: (groupId: number, receiptId: string) => `/api/groups/${groupId}/receipts/${receiptId}/image`,

  invite: (token: string) => request<InviteView>(`/invites/${encodeURIComponent(token)}`),
  join: (token: string, choice: { memberId?: number; name?: string; password?: string }) => request<{ groupId: number }>(`/invites/${encodeURIComponent(token)}/join`, { json: choice }),
  recoverGuest: (token: string, password: string) => request<{ groupId: number }>(`/invites/${encodeURIComponent(token)}/recover`, { json: { password } }),
};
