export type UserRole = 'admin' | 'comercial' | 'logistica' | 'cliente_b2b';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  clientId: string | null;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
  };
}
