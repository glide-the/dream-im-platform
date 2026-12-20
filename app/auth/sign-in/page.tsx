// [Input] Provider-signed OAuth continuation or restricted local device return.
// [Output] Password/register/Google login with preserved provider context.
// [Sync] 2026-12-20: render the validated Google recovery state on the first response.
// [Pos] Unified Admin login entry.
// [Sync] 2026-11-02: preserve the user's signed Google selection through the system browser entry.
// [Sync] 2026-12-20: keep an interrupted app password request out of the generic credential form.
import { localLoginReturn, searchParamsFromPage, googleLoginContext, nativePasswordContext } from "../../lib/auth/pageContext";
import { authConfiguration } from "../../lib/auth/config";
import AuthSignIn from "./AuthSignIn";
export const dynamic = "force-dynamic";
export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = searchParamsFromPage(await searchParams);
  const { secret } = authConfiguration();
  const google = await googleLoginContext(query, secret);
  const nativePassword = google ? null : await nativePasswordContext(query, secret);
  return <AuthSignIn returnTo={localLoginReturn(query)} googleContext={google} nativePassword={nativePassword} />;
}
