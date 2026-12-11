# Backend endpoint test matrix

Run the repeatable HTTP endpoint suite from `Backend/`:

```sh
npm run test:endpoints
```

Run the endpoint suite together with all utility and model tests:

```sh
npm test
```

`endpoints.test.js` sends HTTP requests through the real Express app. MongoDB models,
Google token verification, email delivery, USDA/Gemini calls, and Cloudinary are
stubbed so the suite is deterministic and does not require credentials or network
access. It exercises route registration, authentication, validation, success
responses, persistence failures, and upload cleanup. It does not replace a
deployment smoke test against configured external services.

## Automated coverage

| Method and path | Covered cases |
| --- | --- |
| `POST /register` | Valid registration, email normalization, optional age validation, password hashing, existing account, duplicate-key race |
| `POST /login` | Malformed input, missing account, passwordless account, wrong password, valid session, database failure |
| `POST /auth/google` | Missing credential/configuration, invalid and unverified claims, new account, verified profile image, conflicting Google identity, existing account linking |
| `POST /auth/email-otp/request` | Invalid email, missing auth configuration, unknown account privacy, successful request, cooldown, request-window limit, email delivery failure |
| `POST /auth/email-otp/register/request` | Existing-account privacy behavior and delivery failure |
| `POST /auth/email-otp/verify` | Malformed code, expired/locked code, wrong-code attempt increment, successful atomic consumption, missing account, failed consumption |
| `POST /auth/email-otp/register/verify` | Malformed input, age validation, verified registration, existing account |
| `GET /foods` | Authenticated result and database failure |
| `GET /foods/:name` | Literal regex escaping, result, no match, invalid term length, database failure |
| `GET /foods/usda/search` | Query validation, normalized result, upstream rate limit, upstream failure |
| `GET /foods/usda/:fdcId` | ID validation, successful detail, missing API key |
| `POST /foods/identify` | Missing file, unsupported media type, invalid signature, oversize file, missing configuration, successful identification, upstream rate limit |
| `POST /track` | Local and USDA logs, invalid date/ID/quantity/nutrients, missing user/food, database failure |
| `GET /track/:userId/:date` | Own history, local-day range, invalid date/range/user ID, forbidden cross-account access, database failure |
| `GET /plans/active` | Active plan response and database failure |
| `POST /plans` | Invalid profile, successful plan creation, database failure |
| `POST /plans/:planId/checkins` | Invalid ID/weight/date, future/out-of-plan date, missing plan, successful update |
| `PUT /plans/:planId/targets` | Invalid ID, missing plan, rejected targets, valid target update |
| `GET /blogs` | Public feed, followed-creator filter, database failure |
| `POST /blogs` | Invalid post/media, successful upload, file-count and file-size limits, missing storage configuration, database failure and media cleanup |
| `POST /users/:userId/follow` | Invalid/self ID, missing creator, successful follow |
| `DELETE /users/:userId/follow` | Successful unfollow |
| `POST /blogs/:blogId/upvote` | Invalid/missing post, add vote, remove vote |
| `POST /blogs/:blogId/comments` | Empty/oversized comment, missing post, successful comment |
| `PUT /profile/avatar` | Invalid avatar, missing account, successful avatar selection |
| `POST /profile/avatar/upload` | Missing file/storage, unsupported type, invalid signature, oversize file, successful upload and old-image cleanup, failed save and uploaded-image cleanup |
| `GET /water/goal` | Default goal, missing account, database failure |
| `PUT /water/goal` | Invalid amount, valid update, missing account |
| `GET /water/:date` | Invalid date, successful entries, missing account, database failure |
| `POST /water` | Invalid amount/date, successful entry, missing account, database failure |
| `GET /` and unknown paths | API health response and 404 response |
| All protected routes | Missing token, malformed token, wrong authorization scheme |

## Repeatable live smoke-test sheet

Use a non-production environment with test accounts and disposable data. Do not
paste credentials, bearer tokens, verification codes, or private images into this
sheet. Mark each row after testing against the deployed API.

| Check | Result (pass/fail/blocked) | Date / build | Notes (no secrets) |
| --- | --- | --- | --- |
| Backend health endpoint responds | | | |
| Registration and password login | | | |
| Google sign-in with configured client ID | | | |
| Email OTP request, expiry, and verification | | | |
| Local food search and food logging | | | |
| USDA search and serving details with production API key | | | |
| Food photo identification with configured Gemini key | | | |
| Food history ownership and date-range retrieval | | | |
| Plan creation, target update, and check-in | | | |
| Community post, media upload, feed, follow, upvote, and comment | | | |
| Avatar selection and Cloudinary profile upload | | | |
| Water goal and daily log | | | |
| CORS, invalid bearer token, and unknown route responses | | | |
| Database outage behavior and recovery | | | |
