# Security Summary

**Reviewed Files**: 48 (client `src/`, backend `server.ts` & `server/`, `firestore.rules`, `capacitor.config.json`, `firebase.json`, and `public/` compliance pages)
**Issues Resolved**: 2

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Room Creation Rate Limits & Security Headers | `server.ts` | 33 | Multiplayer room-creation endpoints (`POST /api/rooms` and `POST /api/duels`) lacked per-IP throttling and global security headers (`nosniff`, referrer policy, permissions policy). | Medium | Fixed | Added baseline security headers and a bounded per-IP rate limiter (30 rooms/minute) that clears expired entries automatically. |
| Store Bundle Hygiene | `.github/workflows/build-android.yml`, `.github/workflows/build-ios.yml` | 64 / 29 | Unused chat screenshot attachments under `public/assets/aistudio/` (~3.4 MB) were being copied into `dist/` during production builds. | Low | Fixed | Added `rm -rf dist/assets/aistudio` right after `npm run build` in both Android and iOS workflows and enforced it in the compliance check. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Secrets & Keystores | `.gitignore`, `mobile/android/google-services.json`, `.github/workflows/security-and-compliance.yml` | No private keys, service accounts, or signing keystores exist in the repo; `google-services.json` was moved out of `public/` and `.gitignore` blocks `*.jks`, `*.keystore`, `*.p12`, and `*.mobileprovision`. |
| Dependency Health | `bun.lock` / `package.json` | `bun audit` checked all 450 packages and reported **0 vulnerabilities**. |
| Safe Rendering & Execution | `src/`, `server/`, `index.html` | Zero uses of `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, `new Function`, or shell execution. |
| Firestore Access Rules | `firestore.rules` | Passed `@firebase/eslint-plugin-security-rules` with 0 errors and is deployed to `hexa-stack-games`; uses default-deny, verified account checks, owner-only cloud saves, strict key allowlists, server timestamps, and zero-PII leaderboard tags. |
| CORS & WebSocket Boundaries | `server.ts` | Strict allowlist CORS (no wildcard `*`) permitting Capacitor shells, `APP_URL`, and `ALLOWED_ORIGINS`; 4 KB JSON body cap and 2 KB WebSocket frame cap. |
| Store Compliance | `capacitor.config.json`, `public/*.html`, `src/game/cloudSync.ts` | Targets Capacitor 8 / Android 16 (API 36), disables mixed content and WebView debugging, ships Privacy/Ads/Disclaimer/Data Retention pages + `app-ads.txt`, and supports in-app cloud data deletion (`deleteCloudUserData`). |

### Manual Pre-Launch Follow-Ups (Store Console)
| Item | Status | Action Needed |
|---|---|---|
| Android SHA-1 / SHA-256 Fingerprints | Needs Follow-Up | Add your upload / Play App Signing SHA-1 & SHA-256 in Firebase Console → `hexa-stack-games` → Project Settings → Android (`com.hexaflow.game`), then replace `mobile/android/google-services.json` so native Android Google Sign-In works. |
| iOS `GoogleService-Info.plist` | Needs Follow-Up | Download from Firebase Console → Project Settings → iOS (`com.hexaflow.game`) and add to `mobile/ios/GoogleService-Info.plist` before building signed iOS releases. |
| Google Sign-In & Authorized Domains | Needs Follow-Up | Confirm **Authentication → Sign-in method → Google** is enabled and your live web/published domains are listed under **Authorized domains**. |

## PoC Verification

### Room Creation Flood Protection (`POST /api/rooms` & `POST /api/duels`)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing API Rate Limiting & Security Headers |
| Impact | Medium |
| Affected File | `server.ts:33-112` |
| Test Scenario | Sending 35 rapid `POST /api/rooms` requests from the same IP address within 60 seconds. |

#### How It Was Fixed
Added a bounded per-IP counter (`allowRoomCreate`, max 30 rooms/minute per IP) on both room creation endpoints and attached standard security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) globally.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Requests 1–30 arrive at `POST /api/rooms` | Counter increments safely inside bounded map; returns `201` with room code and security headers. |
| 2 | Request 31 arrives within the same 60-second window | `allowRoomCreate(clientIp)` returns `false`. |
| 3 | Final result | **Blocked with HTTP `429` (`{ "error": "rate_limited" }`)** |

#### Conclusion
**Fix Verified** - Repeated automated room creation from one client cannot exhaust server memory while normal players create rooms seamlessly.

### Store Bundle Screenshot Exclusion

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unintended Debug Assets in Store Bundle |
| Impact | Low |
| Affected File | `.github/workflows/build-android.yml:64`, `.github/workflows/build-ios.yml:29` |
| Test Scenario | Running `npm run build` followed by `rm -rf dist/assets/aistudio` and executing the compliance gate check. |

#### How It Was Fixed
Confirmed zero references to `assets/aistudio` exist in `src/`, `index.html`, or `public/`, then added automatic removal of `dist/assets/aistudio` inside both native build workflows and asserted its absence inside `security-and-compliance.yml`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `npm run build` copies `public/` into `dist/` | Temporary screenshots appear in `dist/assets/aistudio`. |
| 2 | `rm -rf dist/assets/aistudio` runs before `npx cap sync` | Unused debug screenshots are stripped (~3.4 MB saved). |
| 3 | Compliance gate checks `fs.existsSync("dist/assets/aistudio")` | **Handled Safely** (asserts `false`). |

#### Conclusion
**Fix Verified** - Play Store and App Store builds stay lean and never package internal chat screenshots.
