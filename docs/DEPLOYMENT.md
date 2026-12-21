
# Backend deployment checklist

1. Provision a Linux VPS with Docker and Node.js 20+.
2. Copy `backend/` to the server.
3. Build the worker image using `docker build -t coding-ai-android-builder:latest -f Dockerfile.worker .`.
4. Create `.env` from `.env.example`, add provider API keys, and set `DATA_DIR`.
5. Run `npm install && npm start` behind an HTTPS reverse proxy.
6. Configure authentication and user-scoped project directories before allowing public access.

## Security
The sample API has no authentication and is intended for private testing only. Do not expose it publicly as-is. ZIP extraction and generated source code are untrusted. Keep the build worker isolated, network-disabled, resource-limited, and disposable. Add archive entry count/expanded-size limits, malware scanning, API authentication, rate limits, per-user quotas, and cleanup policies.

## Release signing
Do not put a keystore or passwords in source control or AI prompts. Add signing in the worker using secrets injected from a secret manager at build time. Until configured, release output is not a distributable signed release.
