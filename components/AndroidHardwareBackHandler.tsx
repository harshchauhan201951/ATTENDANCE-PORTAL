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
    void App.addListener("backButton", ({ canGoBack }) => {
      const currentPath = pathnameRef.current || window.location.pathname;
      const role = currentPath.startsWith("/teacher") ? "teacher" : currentPath.startsWith("/student") ? "student" : null;

      const openDialog = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
      if (openDialog) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }

      if (!role) {
        if (canGoBack) router.back();
        return;
      }

      const dashboardPath = role === "teacher" ? "/teacher/dashboard" : "/student/dashboard";
      const history = routeHistoryRef.current;
      const previousPath = history.length > 1 ? history[history.length - 2] : undefined;
      const previousIsInRole = previousPath?.startsWith(`/${role}/`) || previousPath === `/${role}`;
      if (previousPath && previousIsInRole) {
        // Use the WebView's real route history so Android Back and in-app
        // navigation stay in sync.
        history.pop();
        if (canGoBack) router.back();
        else router.replace(previousPath);
        return;
      }

      // WebView has no route to return to (for example, a deep link). Keep the
      // signed-in user inside their portal; Home and Recents remain OS controls.
      if (currentPath !== dashboardPath && currentPath !== `/${role}`) {
        history.length = 0;
        router.replace(dashboardPath);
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
