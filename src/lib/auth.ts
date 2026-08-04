import NextAuth from 'next-auth';
import Discord from 'next-auth/providers/discord';

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Discord],
  session: { strategy: 'jwt' },
  callbacks: {
    // Carry Discord's stable user id into the session so the API route can
    // key scores on it — usernames can change, the id never does.
    jwt({ token, account }) {
      if (account?.providerAccountId) token.discordId = account.providerAccountId;
      return token;
    },
    session({ session, token }) {
      if (session.user) session.user.discordId = token.discordId as string;
      return session;
    },
  },
});
