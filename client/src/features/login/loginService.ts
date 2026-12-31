import axios from "axios";
import { AxiosClient } from "../../shared/axios.client";
export interface resultApiString {
  message: string;
  data: unknown;
  statusCode: number
}
export interface userLoginData {
  name: string;
  authenticated: boolean;
  accessToken: string;
  refreshToken: string;
  role: string;
}

export interface googleLoginData {
  authenticated: boolean;
  accessToken: string;
  refreshToken: string;
  user: {
    id: number;
    name: string;
    email: string;
  };
}

export interface currentUserData {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role?: string;
}

export interface checkTokenData {
  accessToken: string;
  refreshToken: string;
  authenticated?: boolean;
  success?: boolean;
}

export interface checkTokenError {
  message: string;
  error: string;
  statusCode: number;
}

export type checkTokenResponse = checkTokenData | checkTokenError;

export const isCheckTokenError = (
  result: checkTokenResponse,
): result is checkTokenError =>
  typeof result === "object" &&
  result !== null &&
  "statusCode" in result &&
  typeof result.statusCode === "number";

export interface userRegister {
  name: string;
  email: string;
  phone: string;
}

export const generateAccessCode = async (phone: string) =>
  await AxiosClient.post<userLoginData[]>("/api/auth/createAccessCode", {
    phoneNumber: phone,
  });

export const verifyAccessCode = async (phone: string, accessCode: string) =>
  await AxiosClient.post<userLoginData>("/api/auth/validateAccessCode", {
    phoneNumber: phone,
    accessCode: accessCode,
  });

export const register = async (data: userRegister) =>
  await AxiosClient.post<resultApiString>(
    "/api/auth/resgisterUser",
    {
      phone: data.phone,
      email: data.email,
      fullName: data.name,
    },
    { timeout: 30000 },
  );

export const setPassword = async (token: string, password: string) =>
  await AxiosClient.post<resultApiString>("/api/auth/setupPassword", {
    token: token,
    password: password,
  });

export const login = async (userName: string, password: string) =>
  await AxiosClient.post<userLoginData>("/api/auth/login", {
    email: userName,
    password: password,
  });

export const loginWithGoogle = async (credential: string) =>
  await AxiosClient.post<googleLoginData>("/api/auth/google", {
    token: credential,
  });

export const getCurrentUser = async () =>
  await AxiosClient.get<currentUserData>("/api/auth/currentuser");

export const checkToken = async (): Promise<checkTokenResponse> => {
  const accessToken = localStorage.getItem("access_token");
  const refreshToken = localStorage.getItem("refresh_token");

  if (!accessToken || !refreshToken) {
    return {
      message: "Missing access or refresh token",
      error: "Unauthorized",
      statusCode: 401,
    };
  }

  try {
    // Bypass AxiosClient's 401 refresh interceptor so check-token's own 401 payload is preserved
    const baseURL =
      AxiosClient.init().defaults.baseURL ||
      import.meta.env.VITE_BACKEND_URL ||
      "http://localhost:3000";
    const { data } = await axios.post<checkTokenResponse>(
      "/api/auth/check-token",
      {
        accessToken,
        refreshToken,
      },
      {
        baseURL,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        timeout: 10000,
      },
    );

    return data;
  } catch (error) {
    if (
      axios.isAxiosError<checkTokenError>(error) &&
      error.response?.status === 401 &&
      error.response.data &&
      typeof error.response.data === "object" &&
      typeof error.response.data.message === "string" &&
      typeof error.response.data.statusCode === "number"
    ) {
      return error.response.data;
    }

    throw error;
  }
};

export const forgetPassword = async (email: string) =>
  await AxiosClient.post<resultApiString>(
    "/api/auth/forgetPassword",
    {
      email: email,
    },
    { timeout: 30000 },
  );
