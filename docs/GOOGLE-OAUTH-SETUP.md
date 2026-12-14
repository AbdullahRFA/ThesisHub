# Google sign-in setup

ThesisHub uses Supabase Auth for Google OAuth. The Google OAuth web client ID and client secret are configured in Supabase; they are not placed in browser code or ThesisHub's `.env.local`.

## Configure the provider

1. In Google Cloud Console, create or select an OAuth 2.0 Client ID of type **Web application**.
2. In Supabase Dashboard, open **Authentication → Sign In / Providers → Google** and copy the callback URL displayed there. For the current project it is:

   `https://qaviowxsbvaqooklfskc.supabase.co/auth/v1/callback`

3. Add that exact URL to the Google OAuth client's **Authorized redirect URIs**. The scheme, host and path must match exactly. Do not use the ThesisHub callback as Google's redirect URI.
4. Copy the Google client ID and client secret into the Supabase Google provider fields and save the provider.
5. In Supabase **Authentication → URL Configuration**, set the Site URL to `http://localhost:3000` for local development and add `http://localhost:3000/auth/callback` to the redirect URL allow-list. The app callback is where Supabase returns the completed session to ThesisHub.
6. Open ThesisHub at `http://localhost:3000` (or use the corresponding `NEXT_PUBLIC_APP_URL`) and choose **Continue with Google**.

There are two distinct redirects: Google returns its authorization code to Supabase at `/auth/v1/callback`; Supabase then returns the user to ThesisHub at `/auth/callback`. The `redirect_uri_mismatch` error is fixed by correcting the Google client's authorized redirect URI, not by adding the Google client ID to client-side application code.

For a different Supabase project or production domain, use that project's callback URL from its Supabase Google provider page and add the matching ThesisHub callback URL to Supabase's allow-list. Keep the Google client secret in Supabase's provider configuration and never commit it.
