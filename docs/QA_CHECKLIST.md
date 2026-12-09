# RAVEN Digital Egypt — QA Checklist

Run these checks against the `redesign-navy-gold` branch preview before merging to the default branch.

## Static assets
- [ ] `index.html` loads `/css/base.css`, `/css/theme-navy-gold.css`, and `/js/app.js` without 404s.
- [ ] Browser console has no uncaught JavaScript errors.
- [ ] Layout remains usable on desktop and mobile widths.

## Routing and roles
- [ ] Login route opens and authentication completes.
- [ ] Guest can open the intended guest pages only.
- [ ] Admin-only pages reject guest/non-admin access.
- [ ] Reloading a deep route preserves the expected page state.
- [ ] Sign-out clears session state and returns to login.

## Request flows
- [ ] Submit a test request with safe dummy data.
- [ ] Request lookup returns only the matching authorized result.
- [ ] Admin can review/update a test request.
- [ ] Empty, invalid, and network-error states display clearly.
- [ ] Realtime updates refresh the UI without repeated duplicate requests.

## Security and data hygiene
- [ ] Use dummy data only during QA; do not use real national IDs, phone numbers, or family details.
- [ ] Verify Supabase RLS policies for guest, authenticated user, and admin roles.
- [ ] Confirm sensitive fields are not exposed in console logs or public client responses.
- [ ] Remove test records after verification.

## Release gate
- [ ] No critical console/network errors.
- [ ] All required flows pass.
- [ ] Preview reviewed before creating/merging a pull request.
