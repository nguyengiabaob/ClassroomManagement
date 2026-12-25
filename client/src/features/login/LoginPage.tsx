import { isAxiosError } from "axios";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Headphones,
  LockKeyhole,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import {
  forgetPassword,
  getCurrentUser,
  login,
  loginWithGoogle,
  register,
} from "./loginService";
import { useNavigate } from "react-router";
import { useDispatch } from "react-redux";
import { saveUserlogined } from "@/redux/usersReducer";
import "./LoginPage.css";
//moi
declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: Record<string, string | number>,
          ) => void;
        };
      };
    };
  }
}

const LoginPage = () => {
  const navigation = useNavigate();
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [showPassword, setShowPassword] = useState(false);
  const [language, setLanguage] = useState<"vi" | "en">("vi");
  const isVi = language === "vi";

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (authMode !== "login") return;

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;

    const renderGoogleButton = () => {
      const container = document.getElementById("google-login-button");
      if (!container || !window.google) return;

      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async ({ credential }) => {
          setGoogleLoading(true);
          try {
            const { data } = await loginWithGoogle(credential);
            localStorage.setItem("access_token", data.accessToken);
            localStorage.setItem("refresh_token", data.refreshToken);
            const { data: currentUser } = await getCurrentUser();
            localStorage.setItem(
              "user_session",
              JSON.stringify({
                ...currentUser,
                authentication: data.authenticated,
              }),
            );
            dispatch(saveUserlogined(currentUser));
            toast.success(
              isVi
                ? "Đăng nhập Google thành công!"
                : "Google login successful!",
            );
            navigation("/", { replace: true });
          } catch {
            toast.error(
              isVi
                ? "Đăng nhập Google thất bại."
                : "Google login failed. Please try again.",
            );
          } finally {
            setGoogleLoading(false);
          }
        },
      });

      container.replaceChildren();
      window.google.accounts.id.renderButton(container, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: "100%",
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (existingScript) {
      if (window.google) renderGoogleButton();
      else
        existingScript.addEventListener("load", renderGoogleButton, {
          once: true,
        });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    document.head.appendChild(script);
  }, [authMode, dispatch, isVi, navigation]);

  const handleRegisterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    const values = new FormData(event.currentTarget);
    setLoading(true);
    try {
      await register({
        name: String(values.get("name") ?? "").trim(),
        email: String(values.get("email") ?? "").trim(),
        phone: String(values.get("phone") ?? "").trim(),
      });
      toast.success(
        isVi
          ? "Đã tạo tài khoản. Vui lòng kiểm tra email để thiết lập mật khẩu."
          : "Account created. Please check your email to set your password.",
      );
      setAuthMode("login");
    } catch (error) {
      const fallback = isVi
        ? "Không thể tạo tài khoản. Vui lòng kiểm tra kết nối và thử lại."
        : "Unable to create your account. Check your connection and try again.";
      const apiMessage = isAxiosError<{ message?: string | string[] }>(error)
        ? error.response?.data?.message
        : undefined;
      const message = Array.isArray(apiMessage)
        ? apiMessage.join(". ")
        : apiMessage;
      toast.error(
        message === "User already exists"
          ? isVi
            ? "Email này đã được đăng ký. Vui lòng đăng nhập hoặc khôi phục mật khẩu."
            : "This email is already registered. Please sign in or reset your password."
          : message || fallback,
      );
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    const email = String(
      new FormData(event.currentTarget).get("email") ?? "",
    ).trim();
    if (!email) return;
    setLoading(true);
    try {
      await forgetPassword(email);
      toast.success(
        isVi
          ? "Đã gửi liên kết đặt lại mật khẩu. Vui lòng kiểm tra email và thư rác."
          : "Reset link sent. Please check your inbox and spam folder.",
      );
    } catch (error) {
      const apiMessage = isAxiosError<{ message?: string | string[] }>(error)
        ? error.response?.data?.message
        : undefined;
      const message = Array.isArray(apiMessage)
        ? apiMessage.join(". ")
        : apiMessage;
      toast.error(
        message === "User not found"
          ? isVi
            ? "Email này chưa được đăng ký."
            : "This email is not registered."
          : isVi
            ? "Không thể gửi email khôi phục mật khẩu. Vui lòng thử lại."
            : message ||
              "Unable to send the password reset email. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSendCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) return;
    const data = new FormData(event.currentTarget);
    const userName = String(data.get("userName") ?? "");
    const password = String(data.get("password") ?? "");
    if (!userName || !password) return;
    setLoading(true);
    try {
      const result = await login(userName, password);
      if (!result.data || result.status !== 200) {
        toast.error(
          isVi
            ? "Không thể đăng nhập. Vui lòng kiểm tra lại thông tin."
            : "Unable to login. Please check your details.",
        );
        return;
      }

      const { accessToken, refreshToken, authenticated } = result.data;
      if (!accessToken || !refreshToken) {
        throw new Error("Missing login tokens");
      }
      localStorage.setItem("access_token", accessToken);
      localStorage.setItem("refresh_token", refreshToken);
      const { data: currentUser } = await getCurrentUser();
      const userSession = {
        ...currentUser,
        authentication: authenticated ?? true,
      };
      localStorage.setItem("user_session", JSON.stringify(userSession));
      dispatch(
        saveUserlogined({
          ...userSession,
          accessToken,
          refreshToken,
        }),
      );
      navigation("/dashboard", { replace: true });
    } catch {
      toast.error(
        isVi
          ? "Không thể đăng nhập. Vui lòng thử lại."
          : "Unable to login. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const modeCopy =
    authMode === "register"
      ? {
          title: isVi ? "Đăng ký doanh nghiệp" : "Create your account",
          subtitle: isVi
            ? "Bắt đầu quản lý dự án và nhân sự trên một nền tảng."
            : "Start managing projects and field crews in one workspace.",
        }
      : authMode === "forgotpassword"
        ? {
            title: isVi ? "Quên mật khẩu?" : "Forgot your password?",
            subtitle: isVi
              ? "Nhập email công vụ để nhận liên kết đặt lại mật khẩu."
              : "Enter your work email to receive a reset link.",
          }
        : {
            title: isVi ? "Đăng nhập hệ thống" : "Sign in to your workspace",
            subtitle: isVi
              ? "Cổng điều hành công trường, công việc & hồ sơ kỹ thuật."
              : "Your construction operations and field control portal.",
          };

  return (
    <main className="login-page">
      <header className="login-header">
        <a
          className="brand"
          href="/login"
          aria-label="LDN Design & Construction login"
        >
          <img
            src="/images/ldn-logo.png"
            alt="LDN Design & Construction"
            className="brand__logo"
          />
        </a>
        <div className="login-header__actions">
          <div className="security-pill">
            <ShieldCheck size={14} />{" "}
            {isVi ? "Kết nối bảo mật TLS 1.3" : "TLS 1.3 secured"}
          </div>
          <div className="language-switch" aria-label="Language">
            <button
              type="button"
              className={isVi ? "active" : ""}
              onClick={() => setLanguage("vi")}
              aria-pressed={isVi}
            >
              VN
            </button>
            <button
              type="button"
              className={!isVi ? "active" : ""}
              onClick={() => setLanguage("en")}
              aria-pressed={!isVi}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      <section className="login-content">
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="auth-card__brand-band">
            <img
              src="/images/ldn-logo.png"
              alt="LDN Design & Construction"
              className="auth-card__logo"
            />
            <span className="auth-card__brand-tag">
              {isVi ? "Cổng xác thực tài khoản" : "Workspace Sign-In"}
            </span>
          </div>

          <div className="auth-card__inner">
            {authMode !== "forgotpassword" && (
              <div className="auth-mode-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "login"}
                  className={`auth-mode-tab ${authMode === "login" ? "is-active" : ""}`}
                  onClick={() => setAuthMode("login")}
                >
                  {isVi ? "Đăng nhập" : "Sign in"}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === "register"}
                  className={`auth-mode-tab ${authMode === "register" ? "is-active" : ""}`}
                  onClick={() => setAuthMode("register")}
                >
                  {isVi ? "Đăng ký" : "Create account"}
                </button>
              </div>
            )}

            <div className="auth-card__heading">
              <h1 id="auth-title">{modeCopy.title}</h1>
              <p>{modeCopy.subtitle}</p>
            </div>

            {authMode === "login" && (
              <form className="auth-form" onSubmit={handleSendCode}>
                <div className="auth-field">
                  <Label htmlFor="userName">
                    {isVi ? "Email công vụ" : "Work email"}
                  </Label>
                  <div className="auth-input">
                    <Mail size={16} />
                    <Input
                      id="userName"
                      name="userName"
                      type="email"
                      placeholder="ten.nhanvien@congty.com"
                      autoComplete="username"
                      required
                    />
                  </div>
                </div>
                <div className="auth-field">
                  <Label htmlFor="password">
                    {isVi ? "Mật khẩu" : "Password"}
                  </Label>
                  <div className="auth-input">
                    <LockKeyhole size={16} />
                    <Input
                      id="password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      placeholder="••••••••"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword
                          ? isVi
                            ? "Ẩn mật khẩu"
                            : "Hide password"
                          : isVi
                            ? "Hiện mật khẩu"
                            : "Show password"
                      }
                    >
                      {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>
                <div className="form-options">
                  <label className="remember">
                    <Checkbox name="remember" />{" "}
                    {isVi ? "Ghi nhớ phiên đăng nhập" : "Remember this session"}
                  </label>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => setAuthMode("forgotpassword")}
                  >
                    {isVi ? "Quên mật khẩu?" : "Forgot password?"}
                  </button>
                </div>
                <Button
                  className="login-submit"
                  type="submit"
                  disabled={loading || googleLoading}
                >
                  {loading ? (
                    <Spinner />
                  ) : (
                    <>
                      {isVi ? "Đăng nhập" : "Sign in"}
                      <LogIn size={16} />
                    </>
                  )}
                </Button>
                <div className="auth-divider">
                  <Separator />
                  <span>{isVi ? "Hoặc tiếp tục với" : "Or continue with"}</span>
                </div>
                {import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
                  <div className="google-login-wrap">
                    <div
                      id="google-login-button"
                      className={`w-full google-login${googleLoading ? " is-loading" : ""}`}
                      aria-busy={googleLoading}
                    />
                    {googleLoading && (
                      <div
                        className="google-login-overlay"
                        role="status"
                        aria-live="polite"
                      >
                        <Spinner className="size-4 text-[#855f1b]" />
                        <span>
                          {isVi
                            ? "Đang đăng nhập Google..."
                            : "Signing in with Google..."}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="google-placeholder">
                    Google Workspace{" "}
                    <span>
                      {isVi ? "chưa được cấu hình" : "is not configured"}
                    </span>
                  </div>
                )}
                <p className="create-account">
                  {isVi
                    ? "Chưa có tài khoản doanh nghiệp?"
                    : "Need an enterprise account?"}{" "}
                  <button type="button" onClick={() => setAuthMode("register")}>
                    {isVi ? "Đăng ký ngay" : "Create one"}
                  </button>
                </p>
              </form>
            )}

            {authMode === "register" && (
              <form className="auth-form" onSubmit={handleRegisterSubmit}>
                <div className="auth-field">
                  <Label htmlFor="register-name">
                    {isVi ? "Họ và tên" : "Full name"}
                  </Label>
                  <div className="auth-input">
                    <User size={16} />
                    <Input
                      id="register-name"
                      name="name"
                      placeholder="Nguyen Gia Bao"
                      required
                    />
                  </div>
                </div>
                <div className="auth-field">
                  <Label htmlFor="register-email">Email</Label>
                  <div className="auth-input">
                    <Mail size={16} />
                    <Input
                      id="register-email"
                      name="email"
                      type="email"
                      placeholder="ky.su@constructfriendly.vn"
                      required
                    />
                  </div>
                </div>
                <div className="auth-field">
                  <Label htmlFor="register-phone">
                    {isVi ? "Số điện thoại" : "Phone number"}
                  </Label>
                  <div className="auth-input">
                    <Phone size={16} />
                    <Input
                      id="register-phone"
                      name="phone"
                      type="tel"
                      placeholder="+84 123 456 789"
                      required
                    />
                  </div>
                </div>
                <Button
                  className="login-submit login-submit--action"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? (
                    <Spinner />
                  ) : (
                    <>
                      {isVi ? "Tạo tài khoản" : "Create account"}
                      <ArrowRight size={16} />
                    </>
                  )}
                </Button>
                <button
                  type="button"
                  className="back-button"
                  onClick={() => setAuthMode("login")}
                >
                  <ArrowLeft size={15} />
                  {isVi ? "Quay lại đăng nhập" : "Back to login"}
                </button>
              </form>
            )}

            {authMode === "forgotpassword" && (
              <form className="auth-form" onSubmit={resetPassword}>
                <div className="auth-field">
                  <Label htmlFor="reset-email">Email</Label>
                  <div className="auth-input">
                    <Mail size={16} />
                    <Input
                      id="reset-email"
                      name="email"
                      type="email"
                      placeholder="ky.su@constructfriendly.vn"
                      required
                    />
                  </div>
                </div>
                <Button
                  className="login-submit"
                  type="submit"
                  disabled={loading || googleLoading}
                >
                  {loading ? (
                    <Spinner />
                  ) : (
                    <>
                      {isVi ? "Gửi liên kết đặt lại" : "Send reset link"}
                      <ArrowRight size={16} />
                    </>
                  )}
                </Button>
                <button
                  type="button"
                  className="back-button"
                  onClick={() => setAuthMode("login")}
                >
                  <ArrowLeft size={15} />
                  {isVi ? "Quay lại đăng nhập" : "Back to login"}
                </button>
              </form>
            )}

            <div className="support-box">
              <Headphones size={16} />
              <p>
                <strong>
                  {isVi ? "Hỗ trợ kỹ thuật:" : "Technical support:"}
                </strong>{" "}
                <a href="tel:19006868">1900 6868</a>
              </p>
            </div>
          </div>
        </section>
      </section>

      <footer className="login-footer">
        <p>© 2026 ConstructFriendly</p>
        <nav aria-label="Footer">
          <a href="#terms">{isVi ? "Điều khoản" : "Terms"}</a>
          <a href="#privacy">{isVi ? "Bảo mật" : "Privacy"}</a>
          <a href="#support">{isVi ? "Hỗ trợ" : "Support"}</a>
        </nav>
      </footer>
    </main>
  );
};

export default LoginPage;
