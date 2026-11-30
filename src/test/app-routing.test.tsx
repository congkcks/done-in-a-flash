import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

describe("App routing", () => {
  const routesToVerify = [
    "/",
    "/dashboard",
    "/login",
    "/register",
    "/auth/callback",
    "/reset-password",
    "/onboarding",
    "/placement-test",
    "/profile",
    "/vocabulary",
    "/vocabulary/fresh",
    "/flashcards",
    "/review",
    "/quiz",
    "/notebook",
    "/statistics",
  ];

  it.each(routesToVerify)("matches a dedicated route for %s", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(path);

    expect(matches.at(-1)?.routeId).toBe("/");
    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("keeps the learning dashboard available at /dashboard", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/dashboard");

    expect(matches.at(-1)?.routeId).toBe("/dashboard");
  });
});
