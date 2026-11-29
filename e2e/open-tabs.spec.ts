import { expect, test, type Page } from "@playwright/test";
import { signUpFreshUser, uniqueName } from "./fresh-user";

// Set by the test in a page, never by the app.
declare global {
  interface Window {
    __e2eDocument?: boolean;
    __e2eMessages?: unknown[];
    __e2eChannel?: BroadcastChannel;
  }
}

// A full page load clears the marker; a client navigation keeps it.
async function markDocument(page: Page) {
  await page.evaluate(() => {
    window.__e2eDocument = true;
  });
}

async function isMarkedDocument(page: Page) {
  return page.evaluate(() => window.__e2eDocument === true);
}

// The tab must be hydrated, so its listener is attached before another tab
// changes the account.
async function waitForHydration(page: Page) {
  await page.waitForLoadState("networkidle");
}

// The email is rendered twice in the header (inline and in the closed popover).
function visibleEmail(page: Page, email: string) {
  return page.getByRole("banner").getByText(email).filter({ visible: true });
}

function applicationsHeading(page: Page) {
  return page.getByRole("heading", { name: "Applications" });
}

async function openNewApplication(page: Page) {
  await page
    .getByRole("main")
    .getByRole("link", { name: "New application" })
    .click();
  await expect(page).toHaveURL("/applications/new");
}

async function signOut(page: Page) {
  await page
    .getByRole("banner")
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
}

test("US-0: signing out in one tab sends the other tab to sign-in with a full page load", async ({
  page,
}) => {
  await signUpFreshUser(page);

  const other = await page.context().newPage();
  await other.goto("/");
  await openNewApplication(other);
  await waitForHydration(other);
  await other
    .getByRole("textbox", { name: "Company", exact: true })
    .fill(uniqueName("Unsaved"));
  await markDocument(other);

  await signOut(page);

  await expect(other).toHaveURL("/sign-in");
  expect(await isMarkedDocument(other)).toBe(false);
});

test("US-0: signing in in one tab moves a sign-in tab to that user's list", async ({
  page,
  browser,
}) => {
  // A fresh email: the sign-in doesn't count against a shared user's limit.
  const signUpContext = await browser.newContext();
  let user: Awaited<ReturnType<typeof signUpFreshUser>>;
  try {
    user = await signUpFreshUser(await signUpContext.newPage());
  } finally {
    await signUpContext.close();
  }

  const other = await page.context().newPage();
  await other.goto("/sign-in");
  await waitForHydration(other);
  await markDocument(other);

  await page.goto("/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(other).toHaveURL("/");
  await expect(applicationsHeading(other)).toBeVisible();
  await expect(visibleEmail(other, user.email)).toBeVisible();
  expect(await isMarkedDocument(other)).toBe(false);
});

test("US-0: signing up in one tab moves a sign-in tab to the new user's list", async ({
  page,
}) => {
  const other = await page.context().newPage();
  await other.goto("/sign-in");
  await waitForHydration(other);
  await markDocument(other);

  const user = await signUpFreshUser(page);

  await expect(other).toHaveURL("/");
  await expect(applicationsHeading(other)).toBeVisible();
  await expect(visibleEmail(other, user.email)).toBeVisible();
  expect(await isMarkedDocument(other)).toBe(false);
});

test("US-0: a tab loaded for another user reloads to / and Back doesn't return to the old page", async ({
  page,
  browser,
}) => {
  const other = await page.context().newPage();
  await signUpFreshUser(other);
  await openNewApplication(other);
  await waitForHydration(other);
  await markDocument(other);

  // Swaps the session cookie to user Y without any tab announcing a
  // signed-out state in between.
  const secondContext = await browser.newContext();
  let userY: Awaited<ReturnType<typeof signUpFreshUser>>;
  try {
    userY = await signUpFreshUser(await secondContext.newPage());
    await page.context().addCookies(await secondContext.cookies());
  } finally {
    await secondContext.close();
  }

  await page.goto("/");

  await expect(other).toHaveURL("/");
  await expect(applicationsHeading(other)).toBeVisible();
  await expect(visibleEmail(other, userY.email)).toBeVisible();
  expect(await isMarkedDocument(other)).toBe(false);

  await other.goBack();
  await expect(other).toHaveURL("/");
});

test("US-0: a tab of the same user doesn't reload when another tab announces that user", async ({
  page,
}) => {
  const other = await page.context().newPage();
  await signUpFreshUser(other);
  await waitForHydration(other);

  await other.evaluate(() => {
    window.__e2eMessages = [];
    window.__e2eChannel = new BroadcastChannel("job-tracker:account");
    window.__e2eChannel.onmessage = (event) => {
      window.__e2eMessages?.push(event.data);
    };
  });
  // Main-frame navigations only, one per navigation: a redirect hop has
  // redirectedFrom() set.
  const navigations: string[] = [];
  other.on("request", (request) => {
    if (
      request.isNavigationRequest() &&
      request.frame() === other.mainFrame() &&
      !request.redirectedFrom()
    ) {
      navigations.push(request.url());
    }
  });

  // The third tab: the same context, so the same user.
  const sameUserTab = page;
  await sameUserTab.goto("/");

  // A real message from the same user reached this tab.
  await expect
    .poll(() =>
      other.evaluate(() =>
        (window.__e2eMessages ?? []).some(
          (message) =>
            typeof message === "object" &&
            message !== null &&
            typeof (message as { userId?: unknown }).userId === "string",
        ),
      ),
    )
    .toBe(true);

  // The barrier: this makes the tab navigate once on purpose.
  await signOut(sameUserTab);

  await expect(other).toHaveURL("/sign-in");
  expect(navigations).toHaveLength(1);
});
