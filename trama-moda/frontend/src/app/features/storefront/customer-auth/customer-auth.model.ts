export interface CustomerProfile {
  id: number;
  name: string;
  email: string;
  status: 'pending' | 'active' | 'suspended';
  verifiedAt: string | null;
}

export interface CustomerAuthResponse {
  profile: CustomerProfile;
  expiresAt: string;
}

export interface CustomerMessageResponse {
  message: string;
}
