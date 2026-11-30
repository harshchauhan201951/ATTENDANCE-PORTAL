"use client";

import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/** Keep Android hardware Back inside the signed-in portal instead of exiting the WebView. */
export default function AndroidHardwareBackHandler() {
  const pathname = usePathname();
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  const routeHistoryRef = useRef<string[]>(pathname ? [pathname] : []);

  useEffect(() => {
    pathnameRef.current = pathname;
    if (!pathname) return;
    const history = routeHistoryRef.current;
    if (history.at(-1) !== pathname) history.push(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") return;

    let disposed = false;
    let removeListener: (() => Promise<void>) | undefined;
    void App.addListener("backButton", () => {
      const currentPath = pathnameRef.current || window.location.pathname;
      const role = currentPath.startsWith("/teacher") ? "teacher" : currentPath.startsWith("/student") ? "student" : null;
      if (!role) return;

      const openDialog = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
      if (openDialog) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }

      const dashboardPath = role === "teacher" ? "/teacher/dashboard" : "/student/dashboard";
      const history = routeHistoryRef.current;
      // Drop the current route before navigating so the pathname effect does not
      // immediately add it back to our in-app history.
      if (history.at(-1) === currentPath) history.pop();
      const previousPath = history.at(-1);
      if (previousPath?.startsWith(`/${role}/`) || previousPath === `/${role}`) {
        router.replace(previousPath);
        return;
      }

      // A deep link has no in-app history. Return it to the role dashboard;
      // on the dashboard, consume Back and leave Android Home/Recents to the OS.
      if (currentPath !== dashboardPath && currentPath !== `/${role}`) {
        router.replace(dashboardPath);
      } else {
        history.push(currentPath);
      }
    }).then((listener) => {
      if (disposed) void listener.remove();
      else removeListener = () => listener.remove();
    }).catch((error) => console.warn("Unable to register Android Back handler:", error));

    return () => {
      disposed = true;
      if (removeListener) void removeListener();
    };
  }, [router]);

  return null;
}
