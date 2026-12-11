import { getServerSession, type Session } from "next-auth";
import { unstable_rethrow } from "next/navigation";
import { authOptions } from "@/lib/auth";

// NextAuth throws in production when NEXTAUTH_SECRET is missing or the cookie
// cannot be decoded; treat that as "no session" instead of a 500.
// Next.js control-flow errors (dynamic usage, redirect) must still propagate.
export async function getSafeSession(): Promise<Session | null> {
  try {
    return await getServerSession(authOptions);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Unable to read session", error);
    return null;
  }
}
