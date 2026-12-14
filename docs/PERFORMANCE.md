# Performance verification

## Allocation algorithm

The allocation acceptance suite includes `src/lib/allocation/engine.test.ts`, case “handles a 1,000 group by 100 teacher input efficiently.” It asserts all 1,000 allocation results and a runtime below 2,000 ms. The isolated run on this development machine passed all 10 engine tests; Vitest reported 42 ms total test execution for the file in that run. This measures the pure allocation function, not database reads/writes or an HTTP request.

## API and login load targets

NFR-01 (95% of requests under 500 ms at 500 concurrent users) and NFR-02 (95% of logins under 2 seconds) have not been measured. A Docker-compatible Supabase instance and a non-production load target were unavailable. Do not use production data for load tests.

Before release, run a documented load scenario against a non-production deployment with realistic department, group, allocation and file metadata volumes. Capture p50/p95/p99, error rate, saturation, and environment sizing. Add or change indexes only after query plans and measured database load identify a specific need; no unmeasured index migration was added here.
