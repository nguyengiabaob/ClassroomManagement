import { isAxiosError } from "axios";
import React, { useEffect, useRef, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import "./index.css";

import "./App.css";
import {
  checkToken,
  getCurrentUser,
  isCheckTokenError,
} from "./features/login/loginService";
import { saveUserlogined } from "./redux/usersReducer";
import type { AppDispatch } from "./redux/store";
import { RoutesApp } from "./routes";
import { useDispatch } from "react-redux";
import { LanguageProvider } from "./features/Language/LanguageContext";

function App() {
  const dispatch = useDispatch<AppDispatch>();
  const loginCheckStarted = useRef(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  useEffect(() => {
    if (loginCheckStarted.current) return;
    loginCheckStarted.current = true;

    const checkUserLogin = async () => {
      try {
        const userSession = localStorage.getItem("user_session");
        console.log(
          "window.location.pathname",
          window.location.pathname,
          userSession,
        );

        if (
          window.location.pathname === "/share" ||
          window.location.pathname.startsWith("/share/")
        ) {
          return;
        }
        if (!userSession && window.location.pathname == "/setup-password") {
          return;
        }
        if (!userSession && window.location.pathname !== "/login") {
          window.location.href = "/login";
          return;
        }

        const clearSessionAndRedirect = () => {
          localStorage.removeItem("user_session");
          localStorage.removeItem("access_token");
          localStorage.removeItem("refresh_token");
          dispatch(saveUserlogined(null));

          if (window.location.pathname !== "/login") {
            window.location.href = "/login";
          }
        };

        if (userSession) {
          try {
            const tokenResult = await checkToken();

            if (isCheckTokenError(tokenResult)) {
              console.warn("Token check unauthorized:", tokenResult.message);
              clearSessionAndRedirect();
              return;
            }

            const { accessToken, refreshToken } = tokenResult;

            if (
              typeof accessToken !== "string" ||
              !accessToken.trim() ||
              typeof refreshToken !== "string" ||
              !refreshToken.trim()
            ) {
              throw new Error("Token verification failed");
            }

            localStorage.setItem("access_token", accessToken);
            localStorage.setItem("refresh_token", refreshToken);

            const { data: currentUser } = await getCurrentUser();
            dispatch(
              saveUserlogined({
                ...currentUser,
                authentication: true,
                accessToken,
                refreshToken,
              }),
            );
            if (window.location.pathname === "/login") {
              window.location.href = "/";
              return;
            }
          } catch (error) {
            const status = isAxiosError(error) ? error.response?.status : undefined;
            const isTransientServerOrNetwork =
              isAxiosError(error) && (status === undefined || status >= 500);

            if (isTransientServerOrNetwork) {
              console.warn("Session verification deferred due to transient network/server error.");
              return;
            }

            console.error("Session verification failed:", error);
            clearSessionAndRedirect();
            return;
          }
        }
      } catch (error) {
        console.log(error);
      } finally {
        setIsCheckingSession(false);
      }
    };

    void checkUserLogin();
  }, [dispatch]);

  if (isCheckingSession) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-4"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <Spinner className="size-8 text-[#855f1b]" />
        {/* <p>Checking your session...</p> */}
      </div>
    );
  }

  return (
    <React.Fragment>
      <LanguageProvider>
        <TooltipProvider delay={120}>
          <RoutesApp />
          <Toaster position="top-right" richColors />
        </TooltipProvider>
      </LanguageProvider>
    </React.Fragment>
  );
}

export default App;
