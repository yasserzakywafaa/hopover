# Hopover mockups

Mockups for the Hopover page on the Swissli website (`/lab/hopover`). They're 4500×3000, the same size as the other products' mockups, with WebP versions at 640, 1080 and 2000 px for the site's `USE_S3_WEBP_IMAGES` switch.

| Folder | What |
|---|---|
| `files/` | The 12 files served from `https://hopover.s3.eu-west-2.amazonaws.com/mockups/` |
| `templates/` | HTML/CSS device-frame layouts (`m1` responsive devices, `m2` desktop pages, `m3` mobile screens) |
| `screenshots/` | The www.hopover.net screenshots the templates use |

**Upload** (needs `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`):

```bash
NODE_PATH=server/node_modules node marketing/mockups/upload.cjs --public
```

**Rebuild** after a site redesign:
1. Retake the screenshots with `templates/shoot.js` (needs Playwright).
2. Render with `node templates/render.js "$PWD/templates" 3 m1 m2 m3`.
3. Copy `out/m1.png` → `files/hopover_mockup_responsive_devices.png`, `out/m2.png` → `files/hopover_mockup_desktop_pages.png`, `out/m3.png` → `files/hopover_mockup_mobile_screens.png`, and regenerate the WebP versions.
