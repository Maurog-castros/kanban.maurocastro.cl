import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { getDb } from "@/lib/db";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      authorization: { params: { prompt: "select_account" } },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      const googleProfile = profile as typeof profile & {
        email_verified?: boolean;
        picture?: string;
      };

      if (
        account?.provider !== "google" ||
        !googleProfile?.sub ||
        !googleProfile.email ||
        googleProfile.email_verified !== true
      ) {
        return false;
      }

      await getDb().execute(
        `INSERT INTO users
          (google_subject, email, email_verified_at, display_name, avatar_url, role, last_login_at)
         VALUES (?, ?, NOW(), ?, ?, 'member', NOW())
         ON DUPLICATE KEY UPDATE
          google_subject = VALUES(google_subject),
          email_verified_at = NOW(),
          display_name = VALUES(display_name),
          avatar_url = VALUES(avatar_url),
          last_login_at = NOW()`,
        [
          googleProfile.sub,
          googleProfile.email,
          googleProfile.name ?? googleProfile.email,
          googleProfile.picture ?? null,
        ],
      );

      return true;
    },
  },
};
