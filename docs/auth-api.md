# Mindly Authentication API

## Development configuration

Frontend: http://localhost:5173
Backend: http://localhost:5000
API base: http://localhost:5000/api/auth
Development email inbox: http://127.0.0.1:8025

Use localhost consistently for the frontend and backend.

## Session handling

Authentication uses an HTTP-only session cookie with a
24-hour expiration.

- Include credentials: "include" in frontend API requests.
- Do not store session tokens in localStorage or sessionStorage.
- The browser manages the session cookie automatically.
- State-changing authentication requests must originate from
  the configured FRONTEND_ORIGIN.
- Production deployments require HTTPS.

Example:

```javascript
const response = await fetch(
    "http://localhost:5000/api/auth/login",
    {
        method: "POST",
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            email,
            password,
        }),
    }
);

const data = await response.json();
```

## Validation rules

| Field | Requirements |
|---|---|
| Name | 1–120 characters after trimming |
| Email | Valid email, maximum 254 characters |
| Password | 15–128 Unicode characters |
| Verification/reset token | 43 base64url characters |

Email addresses are normalized to lowercase.

Unexpected JSON fields are rejected. Password confirmation
belongs in the frontend and should not be sent to the API.

## Endpoints

### POST /register

Request:

```json
{
    "name": "Example User",
    "email": "student@example.test",
    "password": "ExamplePassword123!"
}
```

Success: 202 Accepted

The user must verify their email before logging in.

Frontend action: display a check-your-inbox screen.

### POST /verify-email

Request:

```json
{
    "token": "<verification-token>",
    "password": "<original-registration-password>"
}
```

Success: 200 OK

Verification links expire after 30 minutes.

Frontend route: /verify-email

The page must collect the original registration password to
complete verification.

After successful verification, navigate to /login.

### POST /login

Request:

```json
{
    "email": "student@example.test",
    "password": "<password>"
}
```

Success: 200 OK

```json
{
    "status": "success",
    "message": "Login successful.",
    "user": {
        "id": "<uuid>",
        "name": "Example User",
        "email": "student@example.test",
        "emailVerified": true
    }
}
```

The session cookie is set automatically.

Invalid credentials or unavailable accounts return 401.

### GET /me

No request body.

Success: 200 OK

```json
{
    "status": "success",
    "user": {
        "id": "<uuid>",
        "name": "Example User",
        "email": "student@example.test",
        "emailVerified": true
    }
}
```

Unauthenticated requests return 401.

Use this endpoint when the application starts to restore the
authenticated user state.

### POST /logout

No request body required.

Success: 200 OK

The current session is revoked and its cookie is cleared.

Frontend action: clear user state and navigate to /login.

### POST /forgot-password

Request:

```json
{
    "email": "student@example.test"
}
```

Success: 202 Accepted

```json
{
    "status": "success",
    "message": "If an eligible account exists, password reset instructions will be sent."
}
```

Display the same confirmation message regardless of whether
the email belongs to an existing account.

Frontend route: /forgot-password

### POST /reset-password

Request:

```json
{
    "token": "<reset-token>",
    "password": "<new-password>"
}
```

Success: 200 OK

```json
{
    "status": "success",
    "message": "Password reset successfully. Please log in again."
}
```

Frontend route: /reset-password

Reset tokens expire after 30 minutes and can only be used once.
Requesting a new reset token replaces the previous one.

A successful reset revokes all existing sessions.

Do not automatically authenticate the user after resetting
their password. Navigate to /login.

## Email link handling

Verification and password reset links contain their tokens
in the URL fragment:

    /verify-email#token=<token>
    /reset-password#token=<token>

Extract the token using:

```javascript
const params = new URLSearchParams(
    window.location.hash.slice(1)
);

const token = params.get("token");
```

Keep the token in temporary component state and remove the
fragment from the browser address bar after extracting it.

Do not log tokens or persist them in browser storage.

## Error handling

| HTTP status | Meaning |
|---|---|
| 400 | Invalid request, token, or verification details |
| 401 | Invalid credentials or authentication required |
| 403 | Untrusted request origin |
| 415 | Expected application/json |
| 429 | Too many requests |
| 500 | Unexpected server error |

Display the server-provided safe error messages and provide
appropriate loading and retry states.

Disable form submission while requests are pending.

## Current limitations

- Google authentication is not implemented.
- Email delivery uses Mailpit during local development.
- PostgreSQL queues account email. A 202 response acknowledges the request before SMTP delivery.
- Authentication and upload limits use shared PostgreSQL windows. A 429 response includes Retry-After.

Never expose backend environment variables or database
credentials in frontend code.
