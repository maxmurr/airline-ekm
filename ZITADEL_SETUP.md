# Zitadel SSO Integration - Setup Guide

## ✅ Implementation Complete

Zitadel SSO has been successfully integrated into your application using Better Auth's SSO plugin with PKCE support.

## 📋 What Was Done

### 1. **Dependencies Installed**

- ✅ `@better-auth/sso@1.4.10` package added

### 2. **Code Changes**

- ✅ Added `ssoProvider` table to database schema ([`src/server/db/schema.ts`](src/server/db/schema.ts))
- ✅ Added Zitadel environment variables to [`src/env.ts`](src/env.ts)
- ✅ Configured SSO plugin in [`src/lib/auth.ts`](src/lib/auth.ts)
- ✅ Added SSO client plugin to [`src/lib/auth-client.ts`](src/lib/auth-client.ts)
- ✅ Created `handleZitadelSignIn` server action in [`src/lib/auth-actions.ts`](src/lib/auth-actions.ts)
- ✅ Added "Sign in with Zitadel" button to [`src/app/login/_components/LoginForm.tsx`](src/app/login/_components/LoginForm.tsx)

### 3. **Features**

- ✅ PKCE flow support
- ✅ Auto-discovery of OIDC endpoints from Zitadel
- ✅ Respects existing `ENABLE_EMAIL_ARRAY` email filtering
- ✅ Consistent with existing Google/Microsoft OAuth flow
- ✅ Account linking enabled

---

## 🔧 Next Steps - What You Need To Do

### Step 1: Add Environment Variables

Add these variables to your `.env` file:

```bash
# Zitadel SSO Configuration
ZITADEL_ISSUER=http://localhost:8080
ZITADEL_CLIENT_ID=your-client-id-here
ZITADEL_CLIENT_SECRET=your-client-secret-here  # Optional if using pure PKCE
```

### Step 2: Configure Zitadel Application

1. **Access Zitadel Console**
   - Navigate to http://localhost:8080
   - Log in with your admin credentials

2. **Create/Configure Application**
   - Go to your project
   - Create a new application or select an existing one
   - Choose **Web Application** type

3. **Application Settings**

   ```
   Application Type: Web
   Authentication Method: PKCE or CODE
   ```

4. **Redirect URIs**
   Add the following redirect URI:

   ```
   http://localhost:3000/api/auth/sso/callback/zitadel
   ```

   For production, also add:

   ```
   https://yourdomain.com/api/auth/sso/callback/zitadel
   ```

5. **Grant Types**
   - ✅ Authorization Code
   - ✅ Refresh Token (optional)

6. **Scopes**
   Enable the following scopes:
   - ✅ `openid`
   - ✅ `profile`
   - ✅ `email`

7. **Copy Credentials**
   - Copy the **Client ID**
   - Copy the **Client Secret** (if not using pure PKCE)
   - Add them to your `.env` file

### Step 3: Run Database Migration

Run the following command to create the `sso_provider` table:

```bash
bun db:generate && bun db:migrate
```

This will:

- Generate a new migration for the `ssoProvider` table
- Apply the migration to your database

### Step 4: Restart Your Development Server

```bash
bun dev
```

---

## 🧪 Testing

1. Navigate to http://localhost:3000/login
2. You should see three login buttons:
   - Sign in with Google
   - **Sign in with Zitadel** (new!)
   - Sign in with Microsoft
3. Click "Sign in with Zitadel"
4. You'll be redirected to your Zitadel instance
5. Log in with your Zitadel credentials
6. You'll be redirected back to your app, logged in

---

## 🔍 How It Works

```mermaid
sequenceDiagram
    actor User
    participant App as Your App
    participant BetterAuth as Better Auth
    participant Zitadel as Zitadel (localhost:8080)

    User->>App: Click "Sign in with Zitadel"
    App->>BetterAuth: handleZitadelSignIn()
    BetterAuth->>Zitadel: Fetch OIDC discovery
    Zitadel-->>BetterAuth: OIDC metadata
    BetterAuth->>BetterAuth: Generate PKCE challenge
    BetterAuth-->>App: OAuth URL
    App->>Zitadel: Redirect to login
    User->>Zitadel: Authenticate
    Zitadel->>App: Redirect with auth code
    App->>BetterAuth: Process callback
    BetterAuth->>Zitadel: Exchange code for token
    Zitadel-->>BetterAuth: ID token + user info
    BetterAuth->>BetterAuth: Check ENABLE_EMAIL_ARRAY
    BetterAuth->>App: Create session
    App-->>User: Logged in!
```

---

## 📁 Database Schema

The `ssoProvider` table stores SSO provider configurations:

```typescript
{
  id: string; // Unique identifier
  providerId: string; // "zitadel" (unique)
  issuer: string; // "http://localhost:8080"
  domain: string; // "localhost"
  oidcConfig: string; // JSON config (auto-discovered)
  userId: string; // Reference to users table
  createdAt: timestamp;
  updatedAt: timestamp;
}
```

---

## ⚙️ Configuration Details

### OIDC Endpoints (Auto-Discovered)

The SSO plugin automatically discovers these endpoints from:

```
http://localhost:8080/.well-known/openid-configuration
```

- Authorization Endpoint
- Token Endpoint
- JWKS Endpoint
- UserInfo Endpoint

### PKCE Flow

- **Code Verifier**: Randomly generated 43-128 character string
- **Code Challenge**: SHA-256 hash of verifier, base64url encoded
- **Challenge Method**: S256

### User Attribute Mapping

```typescript
{
  id: "sub",                    // Zitadel subject ID
  email: "email",               // User email
  emailVerified: "email_verified",
  name: "name",                 // Display name
  image: "picture"              // Profile picture URL
}
```

---

## 🔒 Security Features

1. **PKCE Flow**: Prevents authorization code interception
2. **Email Filtering**: Respects `ENABLE_EMAIL_ARRAY` whitelist
3. **Account Linking**: Links Zitadel accounts to existing users with same email
4. **State Validation**: Protects against CSRF attacks
5. **Token Validation**: Verifies JWT signatures using Zitadel's JWKS

---

## 🐛 Troubleshooting

### Issue: "No OAuth URL returned from provider"

- **Solution**: Check that `ZITADEL_ISSUER` and `ZITADEL_CLIENT_ID` are set in `.env`
- Verify Zitadel is running at http://localhost:8080

### Issue: Redirect URI mismatch

- **Solution**: Ensure redirect URI in Zitadel matches exactly:
  ```
  http://localhost:3000/api/auth/sso/callback/zitadel
  ```

### Issue: Email not allowed

- **Solution**: If `ENABLE_EMAIL_ARRAY` is set, add your email to the whitelist:
  ```bash
  ENABLE_EMAIL_ARRAY=user1@example.com,user2@example.com
  ```

### Issue: Discovery endpoint fails

- **Solution**: Verify Zitadel is accessible and OIDC discovery is available:
  ```bash
  curl http://localhost:8080/.well-known/openid-configuration
  ```

---

## 🚀 Production Deployment

When deploying to production:

1. **Update Environment Variables**

   ```bash
   ZITADEL_ISSUER=https://your-zitadel-instance.com
   ```

2. **Update Redirect URIs in Zitadel**

   ```
   https://yourdomain.com/api/auth/sso/callback/zitadel
   ```

3. **Update Domain in Configuration**
   Edit [`src/lib/auth.ts`](src/lib/auth.ts):

   ```typescript
   domain: "yourdomain.com",  // Change from "localhost"
   ```

4. **Use Secure Cookies**
   The configuration already handles this automatically based on `NODE_ENV`

---

## 📚 Additional Resources

- [Better Auth SSO Documentation](https://www.better-auth.com/docs/plugins/sso)
- [Zitadel Documentation](https://zitadel.com/docs)
- [OIDC Specification](https://openid.net/specs/openid-connect-core-1_0.html)
- [PKCE RFC](https://datatracker.ietf.org/doc/html/rfc7636)

---

## ✨ Summary

Your application now supports three authentication methods:

1. 🔵 Google OAuth
2. 🛡️ Zitadel SSO (with PKCE)
3. 🟦 Microsoft OAuth

All three respect your existing email filtering logic and provide a seamless user experience!
