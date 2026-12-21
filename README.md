# Coding AI Agent

Android Kotlin client + Node.js backend for an AI-assisted Android project builder.

## What is included
- Android app (Jetpack Compose, dark/neon-cyan UI)
- OpenAI and Gemini provider switch (API keys stay on the backend)
- ZIP project upload and ZIP export
- Project history and code-file editor
- AI coding endpoint and bounded build-error repair loop
- Docker-based cloud build worker for debug/release APKs
- APK download endpoint and build status polling
- Voice command input using Android speech recognition

## Architecture
Android app -> Node.js API -> AI provider + isolated Docker build worker.
The backend stores projects and artifacts in its `data/` directory. Build jobs execute in a Docker container with network disabled, resource limits, a read-only base image, and a per-job project volume.

## Requirements
- JDK 17
- Android Studio / Android SDK (compile the client)
- Node.js 20+
- Docker Engine on the backend host
- OpenAI and/or Gemini API key

## Run backend locally
```bash
cd backend
cp .env.example .env
# Add OPENAI_API_KEY and/or GEMINI_API_KEY
npm install
npm start
```
Default API: `http://localhost:8080`

For a phone to reach a local computer, use the computer's LAN IP instead of localhost. For a deployed server, use HTTPS.

## Build worker image
```bash
cd backend
docker build -t coding-ai-android-builder:latest -f Dockerfile.worker .
```
The worker image contains Android command-line tools, platform tools, JDK 17, and Gradle build support. Android projects should include a Gradle wrapper. The worker invokes `./gradlew` where present, otherwise `gradle`.

## Android app
Open `android/` in Android Studio. Set `BASE_URL` in `app/build.gradle.kts` to your backend URL, then sync and run.
For emulator access to a backend on the same host use `http://10.0.2.2:8080`.
Do not use cleartext HTTP for production; configure HTTPS.

## API overview
- `GET /api/health`
- `GET /api/projects`
- `POST /api/projects` JSON `{ "name": "My app" }`
- `POST /api/projects/:id/upload` multipart field `file` (ZIP)
- `GET /api/projects/:id/files`
- `GET /api/projects/:id/file?path=app/src/main/...`
- `PUT /api/projects/:id/file` JSON `{ "path": "...", "content": "..." }`
- `POST /api/projects/:id/ai` JSON `{ "prompt": "...", "provider": "openai|gemini" }`
- `POST /api/projects/:id/build` JSON `{ "variant": "debug|release", "provider": "openai|gemini", "autoFix": true }`
- `GET /api/builds/:buildId`
- `GET /api/builds/:buildId/apk`
- `GET /api/projects/:id/export`

## Important production notes
This is a runnable starter scaffold, not a hosted build service. You must deploy the backend on a server with Docker and Android SDK build image before cloud builds work. Set strong authentication, TLS, quotas, per-user storage isolation, malware scanning, audit logs, and signed release-key handling before exposing it publicly. The starter intentionally does not accept arbitrary shell commands from the app. Release signing is not configured; unsigned release APKs may be produced unless you add secure signing configuration.
