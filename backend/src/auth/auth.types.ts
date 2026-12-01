export interface JwtAccessPayload {
  sub: string;
  email: string;
  role: string;
  type: "access";
}

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: string;
}

export interface GoogleValidatedProfile {
  provider: "google";
  providerAccountId: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  avatarUrl: string | null;
}

export interface PublicAuthUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  emailVerified: boolean;
  providers: string[];
  hasPassword: boolean;
}
