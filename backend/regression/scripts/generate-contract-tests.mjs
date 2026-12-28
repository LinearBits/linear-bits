import fs from "node:fs";
import path from "node:path";
import {
  allowsMethodNotAllowed,
  allowsServiceUnavailable,
  collectionRoot,
  concretePath,
  registeredRoutes,
  routeFileName,
  routeIsPublic,
  routeKey,
  routeNeedsAdmin,
  routeRequiresServiceCredential
} from "./routes.mjs";

const mode = process.argv[2];
if (mode !== "--write" && mode !== "--check") {
  throw new Error("usage: node scripts/generate-contract-tests.mjs --write|--check");
}

const generatedRoot = path.join(collectionRoot, "90-contract-surface");
const routeMapPath = path.join(generatedRoot, "route-map.json");
const routes = registeredRoutes();
const expectedFiles = new Map();
const routeMap = [];
expectedFiles.set(path.join(generatedRoot, "folder.bru"), "meta {\n  name: 90 Contract Surface\n  seq: 90\n}\n");

const safeMutationBodies = new Map([
  ["PUT /api/admin/billing/entitlements/{key}", {
    service_id: "learn",
    kind: "flag",
    display_name: "Regression probe {{runId}}",
    active: true
  }],
  ["PUT /api/admin/billing/offers/{id}", {
    kind: "product_one_time",
    title: "Regression probe {{runId}}",
    max_quantity: 1,
    visible: false,
    active: false
  }],
  ["POST /api/admin/billing/grant-rules", {
    source_kind: "plan",
    source_id: "free"
  }],
  ["PUT /api/admin/billing/paywalls", {
    ref_type: "item",
    ref_id: "{{missingItemId}}",
    preview: true
  }],
  ["POST /api/admin/users/{id}/credits", {
    delta: 1,
    reason: "bruno_contract_probe_{{runId}}"
  }],
  ["POST /api/friends", {
    friend_profile_id: "{{educatorProfileId}}"
  }]
]);

const dynamicProbePaths = new Map([
  ["GET /api/admin/users/{id}/credits", "/api/admin/users/{{learnerProfileId}}/credits"],
  ["POST /api/admin/users/{id}/credits", "/api/admin/users/{{learnerProfileId}}/credits"],
  ["GET /api/erp/admin/users/{profileId}/workspaces", "/api/erp/admin/users/{{learnerProfileId}}/workspaces"],
  ["GET /api/calendly/connections/{provider}/callback", "/api/calendly/connections/google/callback"]
]);

const erpRuntimeGuards = new Map([
  ["GET /api/erp/status", "expect(status).to.equal(200); expect(res.getBody().mounted).to.equal(true); expect(res.getBody().enabled).to.equal(true);"],
  ["GET /api/erp/admin/overview", "expect(status).to.equal(200);"],
  ["GET /api/erp/admin/users/{profileId}/workspaces", "expect(status).to.equal(200);"]
]);

const directRedirectRoutes = new Set([
  "GET /api/auth/github/callback",
  "GET /api/auth/google/callback",
  "GET /api/calendly/connections/{provider}/callback",
  "GET /api/integrations/storage/{provider}/oauth/callback"
]);

const browserHTMLRoutes = new Set([
  "GET /api/learning-reminders/unsubscribe",
  "POST /api/learning-reminders/unsubscribe",
  "GET /api/learning-drip/unsubscribe",
  "POST /api/learning-drip/unsubscribe",
  "GET /api/learning-email/unsubscribe",
  "POST /api/learning-email/unsubscribe"
]);

const notificationStreams = new Set([
  "GET /api/employer/notifications/stream",
  "GET /api/jobs/notifications/stream"
]);

const serviceAuthHeaders = new Map([
  ["POST /api/collab/authz", "  X-Collab-Secret: {{collabSecret}}"]
]);

const intentionalForbiddenRoutes = new Set([
  "PUT /api/admin/access/domains"
]);

const optionalResourceRoutes = new Set([
  'GET /api/jobs/ai-apply/credentials/password',
  'POST /api/jobs/answers/enrich-from-resume',
  'POST /api/jobs/answers/requests/dismiss',
  'GET /api/jobs/applicant-profile/photo'
]);

const sameOriginRoutes = new Set([
  "PUT /api/admin/engagement/feedback-digest",
  "POST /api/admin/engagement/product-updates"
]);

const domainNames = [...new Set(routes.map((route) => route.domain))].sort();
for (const [domainIndex, domain] of domainNames.entries()) {
  const domainRoutes = routes.filter((route) => route.domain === domain);
  const folderPath = path.join(generatedRoot, domain, "folder.bru");
  expectedFiles.set(folderPath, `meta {\n  name: ${domain}\n  seq: ${domainIndex + 1}\n}\n`);

  for (const [routeIndex, route] of domainRoutes.entries()) {
    const globalIndex = routes.indexOf(route) + 1;
    const relativeFile = path.join("90-contract-surface", domain, routeFileName(route));
    const absoluteFile = path.join(collectionRoot, relativeFile);
    const methodBlock = route.method.toLowerCase();
    const bodyEnabled = ["POST", "PUT", "PATCH"].includes(route.method);
    const body = safeMutationBodies.get(routeKey(route)) ?? {};
    const requestPath = dynamicProbePaths.get(routeKey(route)) ?? concretePath(route.pattern);
    const serviceAuthHeader = serviceAuthHeaders.get(routeKey(route)) ?? "";
    // A signed-in stream stays open, and Bruno waits for the whole response.
    const probeWithoutSession = routeRequiresServiceCredential(route) || notificationStreams.has(routeKey(route));
    const authCookie = serviceAuthHeader || probeWithoutSession
      ? ""
      : routeNeedsAdmin(route) ? "{{adminCookie}}" : routeIsPublic(route) ? "" : "{{learnerCookie}}";
    const octet = globalIndex - 1;
    const proxyIP = `198.18.${Math.floor(octet / 250)}.${(octet % 250) + 1}`;
    const allowedUnavailable = allowsServiceUnavailable(route) ? ", 503" : "";
    const allowedMethodGuard = allowsMethodNotAllowed(route) ? "[405].includes(res.getStatus())" : "false";
    const validSessionGuard = authCookie || serviceAuthHeader ? "expect(status).to.not.equal(401);" : "";
    const validAdminGuard = intentionalForbiddenRoutes.has(routeKey(route))
      ? "expect(status).to.equal(403);"
      : routeNeedsAdmin(route) ? "expect(status).to.not.equal(403);" : "";
    const publicGuard = routeIsPublic(route) ? "expect(status).to.not.equal(401);" : "";
    const staticPathGuard = route.pattern.includes("{") || optionalResourceRoutes.has(routeKey(route))
      ? "" : "expect(status).to.not.equal(404);";
    const directRedirectGuard = directRedirectRoutes.has(routeKey(route))
      ? "expect(status).to.equal(303); expect(res.getHeader('location')).to.exist;"
      : "";
    const errorMediaType = browserHTMLRoutes.has(routeKey(route)) ? "text/html" : "application/json";
    const errorMediaCheck =
      errorMediaType === "application/json"
        ? "expect(contentType).to.match(/^application\\/(?:problem\\+)?json(?:\\s*;|$)/);"
        : `expect(contentType).to.include('${errorMediaType}');`;
    const routeContractGuards = [
      probeWithoutSession ? 'expect(status).to.equal(401);' : '',
      validSessionGuard,
      validAdminGuard,
      publicGuard,
      staticPathGuard,
      directRedirectGuard,
      erpRuntimeGuards.get(routeKey(route))
    ]
      .filter(Boolean)
      .map((guard) => `    ${guard}`)
      .join("\n");
    const settingsBlock = directRedirectRoutes.has(routeKey(route))
      ? "\nsettings {\n  followRedirects: false\n  maxRedirects: 0\n}\n"
      : "";
    const headerLines = [
      "  Accept: application/json",
      `  Origin: ${sameOriginRoutes.has(routeKey(route)) ? "{{baseUrl}}" : "{{origin}}"}`,
      `  X-Forwarded-For: ${proxyIP}`
    ];
    if (bodyEnabled) headerLines.push("  Content-Type: application/json");
    if (authCookie) headerLines.push(`  Cookie: ${authCookie}`);
    if (serviceAuthHeader) headerLines.push(serviceAuthHeader);

    const request = `meta {\n  name: ${routeKey(route)}\n  type: http\n  seq: ${routeIndex + 1}\n  tags: contract, all-routes\n}\n\n${methodBlock} {\n  url: {{baseUrl}}${requestPath}\n  body: ${bodyEnabled ? "json" : "none"}\n  auth: none\n}\n\nheaders {\n${headerLines.join("\n")}\n}\n${bodyEnabled ? `\nbody:json {\n${JSON.stringify(body, null, 2).split("\n").map((line) => `  ${line}`).join("\n")}\n}\n` : ""}\ntests {\n  test(\"responds within the declared local contract\", function () {\n    const status = res.getStatus();\n    expect(status >= 200).to.equal(true);\n    expect(status < 500 || [${allowedUnavailable.slice(2)}].includes(status)).to.equal(true);\n  });\n\n  test(\"reaches the registered method without throttling\", function () {\n    const intentionalMethodGuard = ${allowedMethodGuard};\n    expect(res.getStatus() !== 405 || intentionalMethodGuard).to.equal(true);\n    expect(res.getStatus()).to.not.equal(429);\n  });\n}\n`;

    const mountGuard = `\n  test("does not fall through to the plain ServeMux 404", function () {\n    const contentType = String(res.getHeader('content-type') || '').toLowerCase();\n    const plainMuxNotFound = res.getStatus() === 404 && contentType.includes('text/plain');\n    expect(plainMuxNotFound).to.equal(false);\n  });\n\n  test("honors the route authentication and static-path contract", function () {\n    const status = res.getStatus();\n${routeContractGuards}\n  });\n\n  test("returns structured API errors", function () {\n    const status = res.getStatus();\n    if (status >= 400) {\n      const contentType = String(res.getHeader('content-type') || '').toLowerCase();\n      expect(contentType).to.include('application/json');\n      expect(res.getBody()).to.be.an('object');\n    }\n  });\n`;
    const routeMountGuard = mountGuard
      .replace("returns structured API errors", "returns the declared error media type")
      .replace(
        "      expect(contentType).to.include('application/json');\n      expect(res.getBody()).to.be.an('object');",
        `      const expectedMediaType = '${errorMediaType}';\n      ${errorMediaCheck}\n      if (expectedMediaType === 'application/json') expect(res.getBody()).to.be.an('object');`
      );
    const redirectAwareRequest = settingsBlock
      ? request.replace("\ntests {", `${settingsBlock}tests {`)
      : request;
    const guardedRequest = redirectAwareRequest.replace(/\n}\n$/, `${routeMountGuard}}\n`);
    expectedFiles.set(absoluteFile, guardedRequest);
    routeMap.push({
      method: route.method,
      pattern: route.pattern,
      concretePath: requestPath,
      source: `${route.source}:${route.line}`,
      request: relativeFile
    });
  }
}

expectedFiles.set(routeMapPath, `${JSON.stringify({ generatedAt: "source-derived", routeCount: routes.length, routes: routeMap }, null, 2)}\n`);

function existingGeneratedFiles() {
  if (!fs.existsSync(generatedRoot)) return [];
  const found = [];
  const visit = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else if (entry.isFile() && (entry.name.endsWith(".bru") || entry.name === "route-map.json")) found.push(fullPath);
    }
  };
  visit(generatedRoot);
  return found;
}

const stale = existingGeneratedFiles().filter((file) => !expectedFiles.has(file));
const changed = [];
for (const [file, expected] of expectedFiles) {
  if (!fs.existsSync(file) || fs.readFileSync(file, "utf8") !== expected) changed.push(file);
}

if (mode === "--check") {
  if (changed.length || stale.length) {
    const details = [
      ...changed.map((file) => `outdated: ${path.relative(collectionRoot, file)}`),
      ...stale.map((file) => `stale: ${path.relative(collectionRoot, file)}`)
    ];
    throw new Error(`Bruno route coverage is not synchronized:\n${details.join("\n")}\nRun npm run generate:contracts.`);
  }
  console.log(`Bruno route coverage synchronized: ${routes.length} registered routes, ${routes.length} generated tests.`);
  process.exit(0);
}

for (const [file, expected] of expectedFiles) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, expected);
}
if (stale.length) {
  throw new Error(`refusing to delete ${stale.length} stale generated files; remove them after review, then rerun`);
}
console.log(`Generated ${routes.length} route contract requests across ${domainNames.length} domains.`);
