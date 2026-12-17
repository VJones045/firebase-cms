# Noodlez Factory CMS

A vanilla JavaScript ramen menu and review site with a public browsing/review page and a Firebase-authenticated CMS for administrators. It is a static site and can be hosted on GitHub Pages.

## Run locally

The Firebase SDK uses JavaScript modules, so do not open `index.html` directly as a `file://` URL. From the project directory, start a local web server:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/` in your browser. GitHub Pages also serves the app over HTTPS, which supports the module imports.

## Configure Firebase

1. Create a Firebase project and register a **Web app**.
2. Enable **Email/Password** in Authentication. Create administrator accounts in the Firebase console; visitors do not need an account to browse or submit a review.
3. Create a Realtime Database and a Cloud Storage bucket.
4. Copy the web app configuration into `firebaseConfig` near the top of `app.js`. Replace every `YOUR_...` value with the matching Firebase project value, including the database URL and storage bucket.
5. Add your GitHub Pages origin to **Authentication → Settings → Authorized domains**.
6. Publish the project root using GitHub Pages. The app uses relative asset paths and works at a project-site URL.

The app reads and writes two collections in Realtime Database:

- `/ramenReviews/{reviewId}`: `id`, `reviewer_name`, `reviewer_content`, `reviewer_rating` (1–5 stars), `image`, `ramen_menu_id`, `createdAt`, and `updatedAt`.
- `/ramenMenu/{menuId}`: `id`, `name`, `image`, `rating`, `current_reviewer_number`, `price`, `createdAt`, and `updatedAt`. Rating and review counts shown in the app are calculated from `/ramenReviews`, so public submissions do not need write access to menu items.
- `/ramenReviewComments/{reviewId}/{commentId}`: `id`, `author`, `content`, and `createdAt`. Signed-in administrators can comment on reviews.

Each review is linked to a menu item by `ramen_menu_id`. Visitors can browse dishes and post a name, review, and 1–5 star rating without signing in. Administrators manage menu items and can comment on or delete reviews; review content cannot be edited in the CMS. Menu ratings and review counts are calculated from the review collection. Prices are stored as numbers and displayed in USD. Existing menu/review images are stored under `ramenMenu/{menuId}/` and `ramenReviews/{reviewId}/`; each `image` field contains its Firebase Storage download URL.

Admin sign-in is kept only in memory for the current page. Reloading or reopening the site signs out, and any previously saved Firebase Auth session is cleared at startup.

Existing records under `/ramen` and `/publishers` are not automatically migrated or deleted.

## Security rules

Firebase client configuration is not a secret. Access control must be enforced by Firebase rules, not by hiding the configuration. The [database.rules.json](./database.rules.json) rules allow public reads of the menu and reviews, unauthenticated creation of new reviews only, and signed-in CMS access. Merge them with rules for any other data in your project. To publish the database rules to the `assignment3cms` project used by the app, run `npx firebase-tools deploy --only database --project assignment3cms` from this directory after signing in with `npx firebase-tools login`. Alternatively, publish the rules in Firebase Console → Realtime Database → Rules.

Publish the [storage.rules](./storage.rules) rules in Firebase Console → Storage → Rules so visitors can load menu/review images while only signed-in CMS users can upload or delete them.

These example rules treat every Firebase-authenticated account as an administrator, matching this app's admin-only sign-in flow. Do not enable public account registration with these rules. If the project has other account types, restrict authenticated writes to an admin claim or trusted allowlist. Public reads and writes will fail until compatible rules are published in the Firebase console. Review submissions are text-only; public users cannot upload images.

## Features

- Publicly browse ramen dishes and community reviews.
- Submit a ramen review without creating an account.
- Sign in and out of the admin CMS with Firebase Authentication.
- Comment on and delete community reviews as an administrator.
- Create, edit, and delete ramen menu items with images, ratings, reviewer counts, and prices.
- View menu and review counts, plus the latest reviews.
