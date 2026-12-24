import { magicLinkClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

// Sans baseURL : le client appelle la même origine, ce qui évite les soucis de ports en développement.
export const authClient = createAuthClient({
  plugins: [magicLinkClient()],
});
