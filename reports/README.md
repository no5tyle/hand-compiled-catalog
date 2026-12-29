# Community Performance Reports

Real hardware and Linux distro benchmark reports submitted by the community live here as `reports/<port_id>.json`.

This directory intentionally starts empty—no synthetic or unverified scores are shipped. Submit your own tested configuration via the [Performance Report form](https://github.com/no5tyle/hand-compiled-catalog/issues/new?template=performance-report.yml) or by opening a PR adding `reports/<port_id>.json` and running `node scripts/build-catalog.mjs`.

## Entry Format

```json
{
  "port_id": "zelda64-recompiled",
  "reports": [
    {
      "hardware": "Steam Deck LCD",
      "os": "CachyOS",
      "gpu": "AMD Van Gogh (RDNA 2)",
      "rating": "platinum",
      "fps_avg": 60,
      "resolution": "1280x800",
      "tdp_watts": 8,
      "notes": "Tested in Gaming Mode.",
      "verified_version": "1.2.2",
      "date": "2026-12-30"
    }
  ]
}
```
