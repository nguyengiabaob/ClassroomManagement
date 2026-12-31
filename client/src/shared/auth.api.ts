import axios from "axios";
import { AxiosClient } from "./axios.client";

interface DataToken {
  accessToken: string;
  refreshToken: string;
}
export const refreshToken = async () => {
  const storedRefreshToken = localStorage.getItem("refresh_token");
  const baseURL =
    AxiosClient.init().defaults.baseURL ||
    import.meta.env.VITE_BACKEND_URL ||
    "http://localhost:3000";

  // Call axios directly so an expired refresh token never re-enters the 401 interceptor queue
  const res = await axios.post<DataToken>(
    `/api/auth/refresh`,
    {
      refreshToken: storedRefreshToken,
    },
    {
      baseURL,
      headers: { "Content-Type": "application/json" },
      timeout: 10000,
    },
  );

  return res.data;
};

export const logout = async () => {
  const refreshToken = localStorage.getItem("refresh_token");

  return AxiosClient.post<{ message: string }>(`/api/auth/logout`, {
    refreshToken,
  });
};
