# Changes needed in the Enatega apps

The backend implements the API the apps already call. These app-side changes
are still needed before a test build (none of them are done yet).

## All three apps

1. **Vendor mode:** set `EXPO_PUBLIC_VENDOR_MODE=MULTI` in each app's `eas.json`
   and `.env`. The single-vendor screens call 24 operations we did not build.
2. **Server address:** replace `aws-server-v2.enatega.com` in
   `enatega-multivendor-app/environment.config.js`,
   `enatega-multivendor-rider/environment.ts` and
   `enatega-multivendor-store/environment.ts` with our API domain
   (`https://<domain>/graphql` and `wss://<domain>/graphql`).
3. **Firebase / Expo:** remove Enatega's committed `google-services.json`,
   `GoogleService-Info.plist` and web Firebase config; create our own Firebase
   project and Expo project, and upload the FCM and APNs credentials to Expo.
   Set `EXPO_ACCESS_TOKEN` on the server if Expo push security is enabled.
4. **Google Maps:** put our own Android/iOS Maps keys in the app configs.
5. **Language:** send `X-App-Language: tg` or `ru` from the apps' Apollo link
   (the customer app currently hard-codes `accept-language: en-US`). Add a
   Tajik translation file to each app.
6. **Branding:** app names, icons, bundle ids.

## Customer app

1. **Phone sign-in:** our `verifyOtp(phone, otp)` returns a session
   (`token`, `userId`, `isNewUser`) when the user is not signed in yet. The
   login screen should ask for the phone number, call `sendOtpToPhoneNumber`,
   then `verifyOtp` and store the returned token. Email/Google/Apple sign-in
   screens should be hidden.
2. **Payments:** hide Stripe and PayPal; keep only `COD`.
3. **Totals:** the server recalculates delivery fee, tax and total. The app's
   preview uses the same formula, so they match while `costType` and
   `deliveryRate` come from `configuration`.

## Rider and store apps

No functional changes needed for v1 beyond the list above. Couriers and
merchant staff sign in with the username and password created in the admin.
