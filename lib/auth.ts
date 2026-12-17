import { googleSession } from "./google-session";
import { grantsFor } from "./google-grants";
import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { getDb } from "@/lib/db";

function getAllowedGoogleEmails() {
  return new Set(
    (process.env.ALLOWED_GOOGLE_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      authorization: { params: { scope: "openid email profile" } },
    }),
  ],
  callbacks: {
    async jwt({ token, account }) {
      if (account) {
        delete token.gmail;
        delete token.calendar;
        const previous = await googleSession();
        Object.assign(token, grantsFor(account, previous));
      }
      return token;
    },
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

      const email = googleProfile.email.toLowerCase();
      const allowedEmails = getAllowedGoogleEmails();
      const [[access]] = await getDb().execute<
        import("mysql2/promise").RowDataPacket[]
      >(
        `SELECT id FROM board_invitations WHERE email=? AND accepted_at IS NULL AND expires_at>NOW()
         UNION ALL
         SELECT u.id FROM users u JOIN board_members m ON m.user_id=u.id
         JOIN boards b ON b.id=m.board_id AND b.archived_at IS NULL
         WHERE u.email=? AND u.google_subject=? AND u.status='active'
           AND m.member_type='human' AND b.owner_id<>u.id LIMIT 1`,
        [email, email, googleProfile.sub],
      );

      if (!allowedEmails.has(email) && !access) {
        return false;
      }

      await getDb().execute(
        `INSERT INTO users
          (google_subject, email, email_verified_at, display_name, avatar_url, role, last_login_at)
         VALUES (?, ?, NOW(), ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
          google_subject = VALUES(google_subject),
          email_verified_at = NOW(),
          display_name = VALUES(display_name),
          avatar_url = VALUES(avatar_url),
          status = 'active',
          last_login_at = NOW()`,
        [
          googleProfile.sub,
          email,
          googleProfile.name ?? email,
          googleProfile.picture ?? null,
          allowedEmails.has(email) ? "owner" : "member",
        ],
      );

      return true;
    },
  },
};
