import { api } from "./api";
import { useToast } from "./ui";

/** Starts the sign-in of a server in a new tab. `reload` runs once the gateway has answered. */
export function useSignIn(reload: () => void) {
  const toast = useToast();
  return async (name: string) => {
    // Open the tab synchronously so the browser doesn't block it as a popup.
    const win = window.open("about:blank", "_blank");
    try {
      const r = await api<{ authUrl: string | null }>("POST", `/servers/${name}/authorize`);
      if (r.authUrl && win) win.location.href = r.authUrl;
      else {
        win?.close();
        toast(`${name} is connected`);
      }
      reload();
    } catch (e) {
      win?.close();
      toast((e as Error).message, true);
    }
  };
}
