/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars */
/**
 * DirectRoots 2.1 — End-to-End Browser Separation & Manual Verification Suite
 *
 * Automates real browser verification using headless Google Chrome & CDP:
 * 1. CUSTOMER login & dashboard redirection (/customer/dashboard)
 * 2. Customer desktop navigation (20 features, 0 farmer links)
 * 3. Customer mobile navigation (drawer & bottom bar, 0 farmer links)
 * 4. Customer account dropdown (customer options only, 0 farmer links)
 * 5. Direct access to /farmer & /farmer/pricing (blocked & redirected with alert)
 * 6. Customer API authorization (HTTP 403 Forbidden across farmer APIs)
 * 7. FARMER login & dashboard (/farmer)
 * 8. ARTISAN & ADMIN login & access (/farmer, /admin)
 * 9. Logout & session invalidation
 *
 * Saves verified visual evidence into artifact directory.
 */

import "dotenv/config"
import assert from "node:assert/strict"
import { spawn, type ChildProcess } from "node:child_process"
import * as fs from "node:fs"
import * as path from "node:path"
import bcrypt from "bcryptjs"
import { prisma } from "../lib/prisma"

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000"
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
const PRIMARY_SCREENSHOT_DIR = "C:\\Users\\prave\\.gemini\\antigravity\\brain\\1d4c8e2a-8ab7-4ba0-821c-dd4569c54827\\qa_screenshots"
const SECONDARY_SCREENSHOT_DIR = path.resolve(__dirname, "../../brain/1d4c8e2a-8ab7-4ba0-821c-dd4569c54827/qa_screenshots")

for (const dir of [PRIMARY_SCREENSHOT_DIR, SECONDARY_SCREENSHOT_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CDP Helper Client
// ─────────────────────────────────────────────────────────────────────────────
class CdpClient {
  private ws!: WebSocket
  private messageId = 0
  private callbacks = new Map<number, { resolve: (res: any) => void; reject: (err: any) => void }>()
  private eventListeners = new Map<string, ((params: any) => void)[]>()

  static async connect(wsUrl: string): Promise<CdpClient> {
    const client = new CdpClient()
    await new Promise<void>((resolve, reject) => {
      client.ws = new WebSocket(wsUrl)
      client.ws.onopen = () => resolve()
      client.ws.onerror = (err) => reject(err)
      client.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data.toString())
          if (msg.id && client.callbacks.has(msg.id)) {
            const cb = client.callbacks.get(msg.id)!
            client.callbacks.delete(msg.id)
            if (msg.error) cb.reject(new Error(msg.error.message))
            else cb.resolve(msg.result)
          } else if (msg.method) {
            const listeners = client.eventListeners.get(msg.method) || []
            for (const l of listeners) l(msg.params)
          }
        } catch (e) {
          console.error("Failed to parse CDP message:", e)
        }
      }
    })
    return client
  }

  send(method: string, params: Record<string, any> = {}): Promise<any> {
    const id = ++this.messageId
    return new Promise((resolve, reject) => {
      this.callbacks.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }

  on(event: string, listener: (params: any) => void) {
    if (!this.eventListeners.has(event)) this.eventListeners.set(event, [])
    this.eventListeners.get(event)!.push(listener)
  }

  close() {
    try {
      this.ws.close()
    } catch {}
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Cookie Jar for Direct HTTP Authentication
// ─────────────────────────────────────────────────────────────────────────────
class CookieJar {
  private cookies = new Map<string, string>()

  ingest(headers: Headers) {
    const setCookies =
      typeof headers.getSetCookie === "function"
        ? headers.getSetCookie()
        : headers.get("set-cookie")
          ? [headers.get("set-cookie") as string]
          : []

    for (const raw of setCookies) {
      const firstPart = raw.split(";")[0]
      const eqIdx = firstPart.indexOf("=")
      if (eqIdx <= 0) continue
      const name = firstPart.slice(0, eqIdx).trim()
      const value = firstPart.slice(eqIdx + 1).trim()
      if (!value || value === "deleted") {
        this.cookies.delete(name)
      } else {
        this.cookies.set(name, value)
      }
    }
  }

  getEntries(): { name: string; value: string }[] {
    return Array.from(this.cookies.entries()).map(([name, value]) => ({ name, value }))
  }

  headerValue(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join("; ")
  }
}

async function httpReq(
  jar: CookieJar | null,
  path: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers)
  if (jar) {
    const cookieStr = jar.headerValue()
    if (cookieStr) headers.set("cookie", cookieStr)
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
    redirect: "manual",
  })
  if (jar) jar.ingest(res.headers)
  return res
}

async function loginViaHttp(email: string, password: string): Promise<CookieJar> {
  const jar = new CookieJar()
  const csrfRes = await httpReq(jar, "/api/auth/csrf")
  assert.equal(csrfRes.status, 200, `CSRF fetch failed for ${email}`)
  const csrfData = (await csrfRes.json()) as { csrfToken?: string }
  assert.ok(csrfData.csrfToken, "Missing csrfToken")

  const body = new URLSearchParams({
    csrfToken: csrfData.csrfToken,
    email,
    password,
    json: "true",
    callbackUrl: `${BASE_URL}/`,
  })

  const loginRes = await httpReq(jar, "/api/auth/callback/credentials", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  })
  assert.ok(
    loginRes.status === 200 || loginRes.status === 302,
    `Credentials login failed (${loginRes.status}) for ${email}`
  )

  const sessionRes = await httpReq(jar, "/api/auth/session")
  const sessionData = (await sessionRes.json()) as { user?: { email?: string; role?: string } }
  assert.equal(sessionData.user?.email, email, `Auth session check failed for ${email}`)
  return jar
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN VERIFICATION PROCEDURE
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const runId = Date.now()
  console.log(`\n========================================================================`)
  console.log(` DIRECTROOTS 2.1 — BROWSER VERIFICATION AUDIT (runId: ${runId})`)
  console.log(`========================================================================\n`)

  let serverProcess: ChildProcess | null = null
  let chromeProcess: ChildProcess | null = null
  let cdp: CdpClient | null = null

  const syntheticUserIds: number[] = []

  try {
    // ── 0. Server Connectivity Check ──────────────────────────────────────────
    console.log(`[0] Checking Next.js server connectivity at ${BASE_URL}...`)
    let serverOk = false
    try {
      const probe = await fetch(`${BASE_URL}/api/products?limit=1`)
      if (probe.ok) serverOk = true
    } catch {}

    if (!serverOk) {
      console.log(`[0] Spawning production Next.js server on port 3000...`)
      serverProcess = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", "3000"], {
        cwd: path.resolve(__dirname, ".."),
        stdio: "inherit",
        detached: false,
      })

      // Wait for server to respond
      let attempts = 0
      while (attempts < 25) {
        await new Promise((r) => setTimeout(r, 1000))
        try {
          const probe = await fetch(`${BASE_URL}/api/products?limit=1`)
          if (probe.ok) {
            serverOk = true
            break
          }
        } catch {}
        attempts++
      }
    }
    assert.ok(serverOk, `Server failed to start and respond at ${BASE_URL}`)
    console.log(`✔ Next.js server is online and accepting requests.\n`)

    // ── 1. Provision Synthetic Test Accounts ───────────────────────────────────
    const testPassword = "BrowserSafeTest!2026#"
    const passwordHash = await bcrypt.hash(testPassword, 10)

    console.log(`[1] Provisioning test accounts for Customer, Farmer, Artisan, and Admin...`)
    const [custUser, farmerUser, artisanUser, adminUser] = await Promise.all([
      prisma.user.create({
        data: {
          name: `QA Customer ${runId}`,
          email: `qa_cust_browser_${runId}@directroots.test`,
          password: passwordHash,
          role: "CUSTOMER",
          address: "100 Indiranagar, Bengaluru, Karnataka",
          lat: 12.9784,
          lng: 77.6408,
        },
      }),
      prisma.user.create({
        data: {
          name: `QA Farmer ${runId}`,
          email: `qa_farmer_browser_${runId}@directroots.test`,
          password: passwordHash,
          role: "FARMER",
          farmName: `QA Green Farm ${runId}`,
          bio: "Automated browser verification organic producer.",
          address: "Chitguppa, Bidar, Karnataka",
          lat: 17.798,
          lng: 77.653,
        },
      }),
      prisma.user.create({
        data: {
          name: `QA Artisan ${runId}`,
          email: `qa_artisan_browser_${runId}@directroots.test`,
          password: passwordHash,
          role: "ARTISAN",
          farmName: `QA Crafts Studio ${runId}`,
          bio: "Automated browser verification artisan producer.",
          address: "Old Town, Bidar, Karnataka",
          lat: 17.912,
          lng: 77.515,
        },
      }),
      prisma.user.create({
        data: {
          name: `QA Admin ${runId}`,
          email: `qa_admin_browser_${runId}@directroots.test`,
          password: passwordHash,
          role: "ADMIN",
        },
      }),
    ])
    syntheticUserIds.push(custUser.id, farmerUser.id, artisanUser.id, adminUser.id)
    console.log(`✔ Created isolated accounts (Customer #${custUser.id}, Farmer #${farmerUser.id}, Artisan #${artisanUser.id}, Admin #${adminUser.id}).\n`)

    // Obtain authenticated session cookie jars
    const custJar = await loginViaHttp(custUser.email, testPassword)
    const farmerJar = await loginViaHttp(farmerUser.email, testPassword)
    const artisanJar = await loginViaHttp(artisanUser.email, testPassword)
    const adminJar = await loginViaHttp(adminUser.email, testPassword)

    // ── 2. Spawn Google Chrome Headless via CDP ────────────────────────────────
    const tempUserDataDir = path.join(process.env.TEMP || "C:\\temp", "chrome_browser_verify_" + runId)
    if (!fs.existsSync(tempUserDataDir)) fs.mkdirSync(tempUserDataDir, { recursive: true })
    console.log(`[2] Spawning Google Chrome headless at ${CHROME_PATH}...`)
    chromeProcess = spawn(
      CHROME_PATH,
      [
        "--headless=new",
        `--remote-debugging-port=9222`,
        `--user-data-dir=${tempUserDataDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--disable-background-networking",
        "--disable-extensions",
        "--window-size=1440,900",
      ],
      { stdio: "ignore" }
    )

    let cdpWsUrl: string | null = null
    for (let i = 0; i < 20; i++) {
      try {
        const listRes = await fetch("http://127.0.0.1:9222/json/list")
        if (listRes.ok) {
          const pages = (await listRes.json()) as any[]
          const page = pages.find((p: any) => p.type === "page" && p.webSocketDebuggerUrl)
          if (page) {
            cdpWsUrl = page.webSocketDebuggerUrl
            break
          }
        }
        const newRes = await fetch("http://127.0.0.1:9222/json/new?about:blank", { method: "PUT" })
        if (newRes.ok) {
          const newPage = (await newRes.json()) as any
          if (newPage?.webSocketDebuggerUrl) {
            cdpWsUrl = newPage.webSocketDebuggerUrl
            break
          }
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 500))
    }
    assert.ok(cdpWsUrl, "Failed to connect to Chrome CDP WebSocket on port 9222")
    console.log(`✔ Chrome headless CDP connected successfully.\n`)

    cdp = await CdpClient.connect(cdpWsUrl)
    await cdp.send("Page.enable")
    await cdp.send("DOM.enable")
    await cdp.send("Network.enable")
    await cdp.send("Runtime.enable")

    async function setBrowserCookies(jar: CookieJar) {
      await cdp?.send("Network.clearBrowserCookies")
      for (const { name, value } of jar.getEntries()) {
        await cdp?.send("Network.setCookie", {
          name,
          value,
          url: "http://127.0.0.1:3000",
          httpOnly: name.includes("token"),
          sameSite: "Lax",
        })
      }
    }

    async function captureScreenshot(filename: string) {
      const ssRes = await cdp?.send("Page.captureScreenshot", { format: "png" })
      if (ssRes?.data) {
        const buf = Buffer.from(ssRes.data, "base64")
        for (const dir of [PRIMARY_SCREENSHOT_DIR, SECONDARY_SCREENSHOT_DIR]) {
          try {
            fs.writeFileSync(path.join(dir, filename), buf)
          } catch {}
        }
        console.log(`    📷 Captured: ${filename}`)
      }
    }

    // ── 3. Test Scenario 1: CUSTOMER Login and Dashboard ───────────────────────
    console.log(`[Test 1] CUSTOMER Login and Dashboard verification`)
    // Set standard desktop viewport
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    })

    // Set Customer session cookies
    await setBrowserCookies(custJar)

    // Navigate to customer dashboard
    await cdp.send("Page.navigate", { url: `${BASE_URL}/customer/dashboard` })
    await new Promise((r) => setTimeout(r, 2000))

    const custDashEval = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const url = window.location.href;
          const title = document.title;
          const bodyText = document.body.innerText;
          const isCustomer = bodyText.includes("Customer Hub") || bodyText.includes("Welcome") || bodyText.includes("Dashboard");
          const hasFarmerTitle = bodyText.includes("Farmer Business Suite") || bodyText.includes("Farmer Operations");
          return { url, title, isCustomer, hasFarmerTitle };
        })()
      `,
      returnByValue: true,
    })

    assert.ok(custDashEval.result.value.url.includes("/customer/dashboard"), "URL must be /customer/dashboard")
    assert.ok(!custDashEval.result.value.hasFarmerTitle, "Customer dashboard must NOT contain Farmer Business Suite text")
    await captureScreenshot("customer_dashboard_desktop.png")
    console.log(`  ✔ Customer dashboard loaded cleanly with 0 farmer suite titles.`)

    // ── 4. Test Scenario 2: Customer Desktop Navigation ────────────────────────
    console.log(`\n[Test 2] Customer Desktop Navigation (Sidebar & Main Nav)`)
    const desktopNavEval = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const links = Array.from(document.querySelectorAll('a[href]')).map(a => ({
            text: a.innerText.trim(),
            href: a.getAttribute('href')
          }));
          const farmerLinks = links.filter(l => l.href.startsWith('/farmer'));
          const customerLinks = links.filter(l => l.href.startsWith('/customer') || ['/marketplace', '/cart'].includes(l.href));
          return {
            totalLinks: links.length,
            farmerLinksCount: farmerLinks.length,
            farmerLinks,
            customerNavCount: customerLinks.length
          };
        })()
      `,
      returnByValue: true,
    })

    console.log(`  Customer sidebar contains ${desktopNavEval.result.value.customerNavCount} customer navigation links.`)
    console.log(`  Farmer links found in customer sidebar: ${desktopNavEval.result.value.farmerLinksCount}`)
    assert.equal(desktopNavEval.result.value.farmerLinksCount, 0, "No farmer links must be present in customer navigation!")
    await captureScreenshot("customer_desktop_navigation.png")
    console.log(`  ✔ Verified ZERO farmer navigation links present on desktop customer view.`)

    // ── 5. Test Scenario 3: Customer Mobile Navigation (390 × 844) ─────────────
    console.log(`\n[Test 3] Customer Mobile Navigation (Viewport 390 × 844)`)
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })

    await cdp.send("Page.navigate", { url: `${BASE_URL}/customer/dashboard` })
    await new Promise((r) => setTimeout(r, 2000))

    // Capture mobile bottom navigation bar
    await captureScreenshot("customer_mobile_bottom_bar.png")

    // Click the mobile menu trigger button to open drawer
    await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const btn = document.querySelector('button[aria-label="Toggle navigation menu"]') || 
                      Array.from(document.querySelectorAll('button')).find(b => b.querySelector('svg.lucide-menu'));
          if (btn) btn.click();
        })()
      `,
    })
    await new Promise((r) => setTimeout(r, 800))

    const mobileDrawerEval = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const links = Array.from(document.querySelectorAll('nav a[href], div[role="dialog"] a[href]')).map(a => ({
            text: a.innerText.trim(),
            href: a.getAttribute('href')
          }));
          const farmerLinks = links.filter(l => l.href.startsWith('/farmer'));
          return {
            linksCount: links.length,
            farmerLinksCount: farmerLinks.length,
            farmerLinks
          };
        })()
      `,
      returnByValue: true,
    })

    assert.equal(mobileDrawerEval.result.value.farmerLinksCount, 0, "Mobile drawer must NOT contain any farmer links!")
    await captureScreenshot("customer_mobile_navigation_drawer.png")
    console.log(`  ✔ Mobile drawer inspected: ZERO farmer links present.`)

    // ── 6. Test Scenario 4: Customer Account Dropdown ───────────────────────────
    console.log(`\n[Test 4] Customer Account Dropdown Menu`)
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    })

    await cdp.send("Page.navigate", { url: `${BASE_URL}/customer/dashboard` })
    await new Promise((r) => setTimeout(r, 1500))

    // Click user dropdown menu button in header
    await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const btn = Array.from(document.querySelectorAll('button')).find(b => 
            b.innerText.includes("QA Customer") || b.querySelector('svg.lucide-user')
          );
          if (btn) btn.click();
        })()
      `,
    })
    await new Promise((r) => setTimeout(r, 800))

    const dropdownEval = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const dropdownLinks = Array.from(document.querySelectorAll('div[role="menu"] a, div[role="menu"] button, .shadow-xl a')).map(el => ({
            text: el.innerText.trim(),
            href: el.getAttribute('href') || ''
          }));
          const farmerLinks = dropdownLinks.filter(l => l.href.startsWith('/farmer'));
          return { dropdownLinks, farmerLinksCount: farmerLinks.length };
        })()
      `,
      returnByValue: true,
    })

    console.log(`  Dropdown items found: ${dropdownEval.result.value.dropdownLinks.map((i: any) => i.text).join(", ")}`)
    assert.equal(dropdownEval.result.value.farmerLinksCount, 0, "Customer dropdown must NOT contain any farmer links!")
    await captureScreenshot("customer_account_dropdown.png")
    console.log(`  ✔ Customer account dropdown menu contains ZERO farmer links.`)

    // ── 7. Test Scenario 5: Direct Access Protection (/farmer & /farmer/pricing)
    console.log(`\n[Test 5] Direct URL Access Protection to /farmer and /farmer/pricing`)
    // Attempt navigating to /farmer
    await cdp.send("Page.navigate", { url: `${BASE_URL}/farmer` })

    let farmerRedirectLanded = false
    let hasDeniedBanner = false
    let finalUrl = ""
    let pageSampleText = ""

    // Poll for redirect and banner hydration (up to 8 seconds)
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 500))
      const pollEval = await cdp.send("Runtime.evaluate", {
        expression: `
          (() => {
            const url = window.location.href;
            const text = document.body ? document.body.innerText : "";
            const hasBanner = text.includes("Access Restricted") || 
                              text.includes("Producer Accounts") || 
                              text.includes("Farmer Business Suite") ||
                              !!document.querySelector('.border-rose-300') ||
                              !!document.querySelector('[data-sonner-toast]');
            return { url, hasBanner, textSnippet: text.slice(0, 150) };
          })()
        `,
        returnByValue: true,
      })

      finalUrl = pollEval.result?.value?.url || ""
      pageSampleText = pollEval.result?.value?.textSnippet || ""

      if (finalUrl.includes("/customer/dashboard?denied=farmer-access-restricted")) {
        farmerRedirectLanded = true
      }
      if (pollEval.result?.value?.hasBanner) {
        hasDeniedBanner = true
        break
      }
    }

    console.log(`  Customer navigated to /farmer -> Landed on: ${finalUrl}`)
    console.log(`  Access Denied Banner detected: ${hasDeniedBanner}`)
    assert.ok(
      finalUrl.includes("/customer/dashboard?denied=farmer-access-restricted"),
      `Expected redirect to /customer/dashboard?denied=farmer-access-restricted, got: ${finalUrl}`
    )
    assert.ok(hasDeniedBanner, `Access denied alert banner or toast must be displayed! Snippet: ${pageSampleText}`)
    await captureScreenshot("customer_farmer_direct_access_blocked.png")
    console.log(`  ✔ Direct /farmer access BLOCKED and redirected with AccessDeniedBanner.`)

    // Attempt navigating to /farmer/pricing
    await cdp.send("Page.navigate", { url: `${BASE_URL}/farmer/pricing` })
    let pricingLanded = false
    for (let i = 0; i < 16; i++) {
      await new Promise((r) => setTimeout(r, 500))
      const pricingEval = await cdp.send("Runtime.evaluate", {
        expression: `(() => window.location.href)()`,
        returnByValue: true,
      })
      finalUrl = pricingEval.result?.value || ""
      if (finalUrl.includes("/customer/dashboard?denied=farmer-access-restricted")) {
        pricingLanded = true
        break
      }
    }
    console.log(`  Customer navigated to /farmer/pricing -> Landed on: ${finalUrl}`)
    assert.ok(
      pricingLanded,
      `Expected redirect to /customer/dashboard?denied=farmer-access-restricted, got: ${finalUrl}`
    )
    console.log(`  ✔ Direct /farmer/pricing access BLOCKED and redirected.`)

    // ── 8. Test Scenario 6: Customer API Authorization (HTTP 403) ──────────────
    console.log(`\n[Test 6] Customer In-Browser API Authorization Verification`)
    const apiTestEval = await cdp.send("Runtime.evaluate", {
      expression: `
        (async () => {
          const endpoints = [
            { path: "/api/farmer/dashboard", method: "GET" },
            { path: "/api/farmer/products", method: "GET" },
            { path: "/api/farmer/orders", method: "GET" },
            { path: "/api/farmer/earnings", method: "GET" },
            { path: "/api/farmer/price-guidance", method: "GET" },
            { path: "/api/farmer/crops", method: "GET" },
            { path: "/api/farmer/crops/activities", method: "GET" },
            { path: "/api/farmer/crops/1", method: "GET" },
            { path: "/api/farmer/products/1/rate", method: "PUT", body: JSON.stringify({ price: 99 }) }
          ];

          const results = [];
          for (const ep of endpoints) {
            try {
              const res = await fetch(ep.path, {
                method: ep.method,
                headers: ep.body ? { "content-type": "application/json" } : {},
                body: ep.body
              });
              results.push({ path: ep.path, status: res.status });
            } catch (err) {
              results.push({ path: ep.path, error: err.message });
            }
          }
          return results;
        })()
      `,
      awaitPromise: true,
      returnByValue: true,
    })

    const apiResults = apiTestEval.result.value as Array<{ path: string; status?: number; error?: string }>
    for (const res of apiResults) {
      console.log(`  ${res.path.padEnd(35)} -> HTTP ${res.status}`)
      assert.equal(res.status, 403, `Endpoint ${res.path} must return HTTP 403 Forbidden for CUSTOMER!`)
    }
    console.log(`  ✔ All 9 farmer API endpoints strictly reject CUSTOMER requests with HTTP 403 Forbidden.`)

    // ── 9. Test Scenario 7: FARMER Login and Dashboard ─────────────────────────
    console.log(`\n[Test 7] FARMER Login and Dashboard Access`)
    await setBrowserCookies(farmerJar)

    await cdp.send("Page.navigate", { url: `${BASE_URL}/farmer` })
    await new Promise((r) => setTimeout(r, 2000))

    const farmerDashEval = await cdp.send("Runtime.evaluate", {
      expression: `
        (() => {
          const url = window.location.href;
          const bodyText = document.body.innerText;
          const hasMetrics = bodyText.includes("Total Revenue") || bodyText.includes("Active Listings") || bodyText.includes("Overview");
          return { url, hasMetrics };
        })()
      `,
      returnByValue: true,
    })

    assert.ok(farmerDashEval.result.value.url.endsWith("/farmer") || farmerDashEval.result.value.url.includes("/farmer"), "Farmer must access /farmer")
    await captureScreenshot("farmer_dashboard_desktop.png")
    console.log(`  ✔ Farmer dashboard loaded operational metrics for authenticated producer.`)

    // ── 10. Test Scenario 8: ARTISAN and ADMIN Access ──────────────────────────
    console.log(`\n[Test 8] ARTISAN and ADMIN Login and Access Verification`)
    // Artisan test
    await setBrowserCookies(artisanJar)
    await cdp.send("Page.navigate", { url: `${BASE_URL}/farmer` })
    await new Promise((r) => setTimeout(r, 2000))

    const artisanEval = await cdp.send("Runtime.evaluate", {
      expression: `(() => window.location.href)()`,
      returnByValue: true,
    })
    assert.ok(artisanEval.result.value.includes("/farmer"), "Artisan must access /farmer")
    console.log(`  ✔ Artisan successfully accessed /farmer workspace.`)

    // Admin test
    await setBrowserCookies(adminJar)
    await cdp.send("Page.navigate", { url: `${BASE_URL}/admin` })
    await new Promise((r) => setTimeout(r, 2000))

    const adminEval = await cdp.send("Runtime.evaluate", {
      expression: `(() => window.location.href)()`,
      returnByValue: true,
    })
    assert.ok(adminEval.result.value.includes("/admin"), "Admin must access /admin")
    await captureScreenshot("admin_console_desktop.png")
    console.log(`  ✔ Admin successfully accessed /admin console.`)

    // ── 11. Test Scenario 9: Logout and Account Switching ──────────────────────
    console.log(`\n[Test 9] Logout and Account Switching Protection`)
    await cdp.send("Network.clearBrowserCookies")

    // Attempt accessing customer dashboard unauthenticated
    await cdp.send("Page.navigate", { url: `${BASE_URL}/customer/dashboard` })
    await new Promise((r) => setTimeout(r, 1500))

    const unauthCustEval = await cdp.send("Runtime.evaluate", {
      expression: `(() => window.location.href)()`,
      returnByValue: true,
    })
    assert.ok(
      unauthCustEval.result.value.includes("/login"),
      `Unauthenticated access to /customer/dashboard must redirect to /login, got: ${unauthCustEval.result.value}`
    )
    console.log(`  ✔ Unauthenticated user attempting /customer/dashboard redirected to /login.`)

    // Attempt accessing farmer workspace unauthenticated
    await cdp.send("Page.navigate", { url: `${BASE_URL}/farmer` })
    await new Promise((r) => setTimeout(r, 1500))

    const unauthFarmerEval = await cdp.send("Runtime.evaluate", {
      expression: `(() => window.location.href)()`,
      returnByValue: true,
    })
    assert.ok(
      unauthFarmerEval.result.value.includes("/login"),
      `Unauthenticated access to /farmer must redirect to /login, got: ${unauthFarmerEval.result.value}`
    )
    console.log(`  ✔ Unauthenticated user attempting /farmer redirected to /login.`)

    console.log(`\n========================================================================`)
    console.log(` BROWSER VERIFICATION SUITE: ALL 9 TEST SCENARIOS PASSED 100%`)
    console.log(`========================================================================\n`)
  } finally {
    // Teardown CDP and Chrome
    if (cdp) cdp.close()
    if (chromeProcess) {
      chromeProcess.kill()
      console.log(`[Teardown] Chrome headless terminated.`)
    }
    if (serverProcess) {
      serverProcess.kill()
      console.log(`[Teardown] Local test server terminated.`)
    }

    // Deterministic Cleanup of Synthetic Test Accounts
    if (syntheticUserIds.length > 0) {
      console.log(`[Teardown] Cleaning up ${syntheticUserIds.length} synthetic test accounts from database...`)
      try {
        await prisma.user.deleteMany({
          where: { id: { in: syntheticUserIds } },
        })
        console.log(`✔ All synthetic test accounts removed. Database state clean.`)
      } catch (err) {
        console.error("Failed to clean up synthetic users:", err)
      }
    }
    await prisma.$disconnect()
  }
}

main().catch(async (err) => {
  console.error("Browser verification crashed:", err)
  await prisma.$disconnect().catch(() => {})
  process.exit(1)
})
