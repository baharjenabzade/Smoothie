# API migration inventory

Generated from the original Python route decorators (including health). The OpenAPI docs routes and the optional Vite production SPA fallback are not included.

| Module | Total | Native Go | Guest only | Forwarded |
|---|---:|---:|---:|---:|
| account | 3 | 0 | 0 | 3 |
| auth | 8 | 2 | 0 | 6 |
| community | 31 | 0 | 0 | 31 |
| content | 4 | 0 | 0 | 4 |
| dictionary | 3 | 0 | 0 | 3 |
| games | 3 | 0 | 0 | 3 |
| groups | 5 | 0 | 0 | 5 |
| listen | 3 | 0 | 0 | 3 |
| main | 1 | 1 | 0 | 0 |
| mock | 5 | 0 | 0 | 5 |
| notifications | 3 | 0 | 0 | 3 |
| onboarding | 3 | 1 | 1 | 1 |
| practice | 16 | 0 | 0 | 16 |
| reviews | 6 | 0 | 0 | 6 |
| rewards | 10 | 1 | 0 | 9 |
| simulator | 6 | 0 | 0 | 6 |
| stories | 8 | 0 | 0 | 8 |
| studio | 23 | 0 | 0 | 23 |
| vocabulary | 9 | 0 | 0 | 9 |
| writing | 6 | 0 | 0 | 6 |
| **Total** | **156** | **5** | **1** | **150** |

The machine-readable inventory is `routes.json`. A forwarded route is **not** migrated to Go; it remains implemented and validated by FastAPI.
