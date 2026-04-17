import type { NextAuthConfig } from 'next-auth';

// Edge-compatible auth config (no Node.js APIs)
// Used by middleware — does NOT include providers
const authConfig: NextAuthConfig = {
  providers: [],
  pages: {
    signIn: '/login',
  },
  callbacks: {
    authorized({ auth }) {
      return !!auth?.user;
    },
  },
  session: {
    strategy: 'jwt',
  },
};

export default authConfig;
